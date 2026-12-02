// @vitest-environment node
// Anti-SSRF: clasificación de IP, validación de URL y cliente saliente seguro (BE-6, 6.1).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { esDireccionPublica } from "@/servidor/seguridad/direccionesIp";
import {
  ErrorDestino,
  resolverDestino,
  validarUrlExterna,
} from "@/servidor/seguridad/destinoExterno";
import { crearFetchSeguro } from "@/servidor/seguridad/fetchSeguro";

describe("esDireccionPublica", () => {
  const publicas = [
    "8.8.8.8",
    "1.1.1.1",
    "93.184.216.34",
    "172.15.0.1",
    "172.32.0.1",
    "100.63.255.255",
    "100.128.0.1",
    "2606:4700:4700::1111",
    "2a00:1450:4001::200e",
    "::ffff:8.8.8.8",
  ];
  const privadas = [
    "0.0.0.0",
    "10.0.0.1",
    "10.255.255.255",
    "100.64.0.1",
    "100.127.255.255",
    "127.0.0.1",
    "127.1.2.3",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.0.0.1",
    "192.0.2.1",
    "192.168.1.1",
    "198.18.0.1",
    "198.19.255.255",
    "198.51.100.7",
    "203.0.113.9",
    "224.0.0.1",
    "239.255.255.255",
    "240.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "ff02::1",
    "2001:db8::1",
    "2002::1",
    "2001::1",
    "64:ff9b::808:808",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::ffff:169.254.169.254",
    "::127.0.0.1",
    "fe80::1%eth0",
    "no-es-ip",
    "",
    "999.1.1.1",
    "1.2.3",
    "01.2.3.4",
    "1:2:3:4:5:6:7:8:9",
    "1::2::3",
  ];
  it.each(publicas)("%s es pública", (ip) => expect(esDireccionPublica(ip)).toBe(true));
  it.each(privadas)("«%s» se rechaza", (ip) => expect(esDireccionPublica(ip)).toBe(false));
});

describe("validarUrlExterna", () => {
  it("acepta una URL https normal y la canoniza", () => {
    const r = validarUrlExterna("https://MCP.Ejemplo.com/mcp?x=1#frag");
    expect(r.host).toBe("mcp.ejemplo.com");
    expect(r.puerto).toBe(443);
    expect(r.canonica).toBe("https://mcp.ejemplo.com/mcp?x=1");
    expect(validarUrlExterna("https://ejemplo.com:8443/mcp").puerto).toBe(8443);
    expect(validarUrlExterna("https://ejemplo.com./mcp").host).toBe("ejemplo.com");
  });
  const malas: Array<[string, string]> = [
    ["http://ejemplo.com/mcp", "esquema_no_permitido"],
    ["ftp://ejemplo.com/", "esquema_no_permitido"],
    ["file:///etc/passwd", "esquema_no_permitido"],
    ["javascript:alert(1)", "esquema_no_permitido"],
    ["https://user:pw@ejemplo.com/", "credenciales_en_url"],
    ["https://user@ejemplo.com/", "credenciales_en_url"],
    ["https://127.0.0.1/", "ip_literal"],
    ["https://2130706433/", "ip_literal"],
    ["https://0x7f000001/", "ip_literal"],
    ["https://0177.0.0.1/", "ip_literal"],
    ["https://127.1/", "ip_literal"],
    ["https://[::1]/", "ip_literal"],
    ["https://[::ffff:127.0.0.1]/", "ip_literal"],
    ["https://8.8.8.8/", "ip_literal"],
    ["https://localhost/", "host_interno"],
    ["https://miservidor/", "host_interno"],
    ["https://nas.local/", "host_interno"],
    ["https://a.internal/", "host_interno"],
    ["https://ejemplo.com:8080/", "puerto_no_permitido"],
    ["https://ejemplo.com:22/", "puerto_no_permitido"],
    ["no es url", "url_invalida"],
    ["", "url_invalida"],
    ["https://ejemplo.com/a b", "url_invalida"],
    ["https://ejemplo.com\\@evil.com/", "url_invalida"],
    [`https://ejemplo.com/${"a".repeat(2100)}`, "url_demasiado_larga"],
  ];
  it.each(malas)("rechaza %s → %s", (url, code) => {
    expect(() => validarUrlExterna(url)).toThrowError(expect.objectContaining({ code }));
  });
});

describe("resolverDestino", () => {
  it("acepta si todas son públicas", async () => {
    const d = await resolverDestino("e.com", async () => [{ address: "8.8.8.8", family: 4 }]);
    expect(d).toHaveLength(1);
  });
  it("rechaza si UNA respuesta es privada (respuesta mixta)", async () => {
    await expect(
      resolverDestino("e.com", async () => [
        { address: "8.8.8.8", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ]),
    ).rejects.toMatchObject({ code: "direccion_no_publica" });
  });
  it("falla si no resuelve o la lista está vacía", async () => {
    await expect(
      resolverDestino("e.com", async () => {
        throw new Error("x");
      }),
    ).rejects.toMatchObject({ code: "dns_no_resuelve" });
    await expect(resolverDestino("e.com", async () => [])).rejects.toMatchObject({
      code: "dns_no_resuelve",
    });
  });
});

describe("fetch seguro (servidor TLS local)", () => {
  let dir: string;
  let ca: string;
  let servidor: https.Server;
  let puerto: number;
  let peticiones = 0;
  const loopback = async () => [{ address: "127.0.0.1", family: 4 }];
  const permitirLoopback = () => true;
  const base = (extra = {}) => ({
    resolutor: loopback,
    esDireccionPublica: permitirLoopback,
    ca,
    ...extra,
  });
  const url = (ruta: string) => `https://ejemplo.test:${puerto}${ruta}`;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "antissrf-"));
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-keyout",
        join(dir, "k.pem"),
        "-out",
        join(dir, "c.pem"),
        "-days",
        "2",
        "-subj",
        "/CN=ejemplo.test",
        "-addext",
        "subjectAltName=DNS:ejemplo.test",
      ],
      { stdio: "ignore" },
    );
    ca = readFileSync(join(dir, "c.pem"), "utf8");
    servidor = https.createServer(
      { key: readFileSync(join(dir, "k.pem")), cert: ca },
      (req, res) => {
        peticiones++;
        if (req.url === "/redir") {
          res.writeHead(302, { location: "https://169.254.169.254/" });
          return res.end();
        }
        if (req.url === "/grande-cl") {
          res.writeHead(200, { "content-length": "5000" });
          return res.end("x".repeat(5000));
        }
        if (req.url === "/grande") {
          res.writeHead(200);
          return res.end("x".repeat(5000));
        }
        if (req.url === "/lento") return void setTimeout(() => res.end("tarde"), 1500);
        if (req.url === "/nada") {
          res.writeHead(204);
          return res.end();
        }
        if (req.url === "/eco") {
          let b = "";
          req.on("data", (c) => (b += c));
          return req.on("end", () => {
            res.writeHead(200, {
              "content-type": "application/json",
              "x-auth": String(req.headers.authorization),
            });
            res.end(b);
          });
        }
        if (req.url === "/sse") {
          res.writeHead(200, { "content-type": "text/event-stream" });
          res.write("data: uno\n\n");
          return void setTimeout(() => res.end("data: dos\n\n"), 50);
        }
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("hola");
      },
    );
    await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
    puerto = (servidor.address() as AddressInfo).port;
  });
  afterAll(() => {
    servidor.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const opc = () => base({ puertosPermitidos: [puerto] });

  it("hace GET y POST con cuerpo y cabeceras", async () => {
    const f = crearFetchSeguro(opc());
    expect(await (await f(url("/"))).text()).toBe("hola");
    const r = await f(url("/eco"), {
      method: "POST",
      body: '{"a":1}',
      headers: { authorization: "Bearer t" },
    });
    expect(r.headers.get("x-auth")).toBe("Bearer t");
    expect(await r.json()).toEqual({ a: 1 });
  });
  it("responde 204 sin cuerpo y permite leer en streaming", async () => {
    const f = crearFetchSeguro(opc());
    const r = await f(url("/nada"));
    expect(r.status).toBe(204);
    expect(r.body).toBeNull();
    expect(await (await f(url("/sse"))).text()).toBe("data: uno\n\ndata: dos\n\n");
  });
  it("no sigue redirecciones", async () => {
    await expect(crearFetchSeguro(opc())(url("/redir"))).rejects.toMatchObject({
      code: "redireccion_no_permitida",
    });
  });
  it("corta respuestas demasiado grandes", async () => {
    const f = crearFetchSeguro({ ...opc(), maxRespuestaBytes: 1000 });
    await expect(f(url("/grande-cl"))).rejects.toMatchObject({
      code: "respuesta_demasiado_grande",
    });
    await expect(f(url("/grande")).then((r) => r.text())).rejects.toMatchObject({
      code: "respuesta_demasiado_grande",
    });
  });
  it("corta si las cabeceras tardan", async () => {
    const f = crearFetchSeguro({ ...opc(), timeoutMs: 200 });
    await expect(f(url("/lento"))).rejects.toMatchObject({ code: "tiempo_agotado" });
  });
  it("rechaza un certificado no confiable (sin la CA de pruebas)", async () => {
    const f = crearFetchSeguro({
      resolutor: loopback,
      esDireccionPublica: permitirLoopback,
      puertosPermitidos: [puerto],
    });
    await expect(f(url("/"))).rejects.toThrow();
  });
  it("rechaza http:// y destinos que resuelven a IP privada (predicado por defecto)", async () => {
    const f = crearFetchSeguro({ resolutor: loopback, ca, puertosPermitidos: [puerto] });
    await expect(f(`http://ejemplo.test:${puerto}/`)).rejects.toMatchObject({
      code: "esquema_no_permitido",
    });
    const antes = peticiones;
    await expect(f(url("/"))).rejects.toMatchObject({ code: "direccion_no_publica" });
    expect(peticiones).toBe(antes);
  });
  it("anti-rebinding: la IP se verifica en cada conexión", async () => {
    let n = 0;
    const f = crearFetchSeguro({
      ...opc(),
      esDireccionPublica: () => ++n === 1,
    });
    expect((await f(url("/"))).status).toBe(200);
    await expect(f(url("/"))).rejects.toMatchObject({ code: "direccion_no_publica" });
  });
  it("hostFijo y hostBloqueado impiden salir a otro host", async () => {
    const fijo = crearFetchSeguro({ ...opc(), hostFijo: "otro.test" });
    await expect(fijo(url("/"))).rejects.toMatchObject({ code: "host_bloqueado" });
    const bloq = crearFetchSeguro({ ...opc(), hostBloqueado: async (h) => h === "ejemplo.test" });
    await expect(bloq(url("/"))).rejects.toMatchObject({ code: "host_bloqueado" });
    expect(new ErrorDestino("host_bloqueado").code).toBe("host_bloqueado");
  });
  it("respeta la señal de aborto", async () => {
    const c = new AbortController();
    const p = crearFetchSeguro(opc())(url("/lento"), { signal: c.signal });
    setTimeout(() => c.abort(new Error("cancelado")), 50);
    await expect(p).rejects.toThrow();
  });
});
