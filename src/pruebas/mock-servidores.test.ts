// Pruebas de las fuentes de ejemplo de servidores, tokens y catálogo (reglas del doc 12 y de la API del panel).
import { describe, expect, it } from "vitest";
import { crearFuenteCatalogoMock } from "@/datos/mock/catalogo";
import { crearFuenteServidoresMock } from "@/datos/mock/servidores";
import { crearFuenteTokensMock } from "@/datos/mock/tokens";
import type { SolicitudServidor } from "@/datos/tipos";

const servidores = () => crearFuenteServidoresMock({ latenciaMs: 0 });

/** Solicitud válida de partida; cada prueba cambia solo lo que quiere probar. */
const base: SolicitudServidor = {
  nombre: "Mi servidor",
  url: "https://mcp.otro-ejemplo.org/mcp",
  token: "secreto-del-servidor",
  confianza: { aceptada: true, clave: "mi-contraseña", idioma: "es" as const },
};

describe("servidores de ejemplo", () => {
  it("ajustes: anota y borra la fecha del token, y rota credenciales con sus comprobaciones", async () => {
    const f = servidores();
    const ok = await f.editar("s-instagram", 1, { tokenEmitidoEn: "2026-11-20" });
    expect(ok).toMatchObject({ tokenEmitidoEn: "2026-11-20", version: 2 });
    await expect(
      f.editar("s-instagram", 2, { tokenEmitidoEn: "2099-01-01" }),
    ).rejects.toMatchObject({
      codigo: "validacion",
    });
    await expect(f.editar("s-ejemplo", 1, { tokenEmitidoEn: "2026-11-20" })).rejects.toMatchObject({
      codigo: "validacion",
    });
    expect(await f.editar("s-instagram", 2, { tokenEmitidoEn: null })).toMatchObject({
      tokenEmitidoEn: null,
      tokenDiasRestantes: null,
    });
    const largo = "a".repeat(40);
    await expect(
      f.rotarCredenciales("s-instagram", { tokenAdmin: largo, clave: "incorrecta" }),
    ).rejects.toMatchObject({ codigo: "clave" });
    await expect(
      f.rotarCredenciales("s-instagram", { tokenAdmin: "corto", clave: "x" }),
    ).rejects.toMatchObject({ codigo: "validacion" });
    await expect(
      f.rotarCredenciales("s-instagram", { tokenMcp: `rechazado${largo}`, clave: "x" }),
    ).rejects.toMatchObject({ codigo: "servidor_no_valido", detalle: { campo: "mcp_token" } });
    const v = (await f.obtener("s-instagram")).version;
    expect(
      (await f.rotarCredenciales("s-instagram", { tokenAdmin: largo, clave: "x" })).version,
    ).toBe(v + 1);
  });

  it("la actividad se pagina con cursor y la cola solo existe en servidores con cola", async () => {
    const f = servidores();
    const p1 = await f.actividad("s-instagram");
    expect(p1.items).toHaveLength(5);
    expect(p1.siguiente).not.toBeNull();
    const p2 = await f.actividad("s-instagram", p1.siguiente);
    expect(p2.items).toHaveLength(3);
    expect(p2.siguiente).toBeNull();
    expect((await f.resumenCola("s-instagram")).pendientes).toBeGreaterThanOrEqual(0);
    await expect(f.resumenCola("s-ejemplo")).rejects.toMatchObject({ codigo: "no_existe" });
  });

  it("secciones: una por categoría con servidores conectados, con su contador (BE-8)", async () => {
    const f = servidores();
    const antes = await f.secciones();
    expect(antes[0]).toMatchObject({ categoria: "social", pendientes: 2 });
    expect(antes[0]?.servidores[0]).toMatchObject({ id: "s-instagram", pendientes: 2 });
    // El externo de ejemplo es de la categoría «otros» y no tiene cola: sin contador.
    const otros = antes.find((x) => x.categoria === "otros");
    expect(otros?.pendientes).toBeNull();
    // Desconectar el único de «social» hace desaparecer su sección.
    await f.desconectar("s-instagram");
    expect((await f.secciones()).some((x) => x.categoria === "social")).toBe(false);
  });

  it("lista el de la plataforma (con herramientas) y el externo (caído, con su declaración)", async () => {
    const lista = await servidores().listar();
    expect(lista.map((s) => [s.origen, s.estado])).toEqual([
      ["platform", "online"],
      ["external", "offline"],
    ]);
    expect(lista[1]?.declaracion?.host).toBe("mcp.ejemplo.org");
    expect(lista[0]?.declaracion).toBeUndefined();
  });

  it("cada servidor tiene categoría, está conectado y lleva versión", async () => {
    const lista = await servidores().listar();
    expect(lista.map((s) => [s.categoria, s.conectado, s.version])).toEqual([
      ["social", true, 1],
      ["otros", true, 1],
    ]);
  });

  it("editar cambia el nombre y la categoría, sube la versión y detecta una versión vieja", async () => {
    const f = servidores();
    const a = await f.editar("s-instagram", 1, { nombre: "  Mi Instagram ", categoria: "otros" });
    expect(a).toMatchObject({ nombre: "Mi Instagram", categoria: "otros", version: 2 });
    expect((await f.obtener("s-instagram")).version).toBe(2);
    await expect(f.editar("s-instagram", 1, { nombre: "X" })).rejects.toMatchObject({
      codigo: "version",
      detalle: { versionActual: 2 },
    });
  });

  it("editar valida: sin cambios, nombre vacío o demasiado largo, categoría inventada o servidor que no existe", async () => {
    const f = servidores();
    for (const cambios of [
      {},
      { nombre: "  " },
      { nombre: "x".repeat(61) },
      { categoria: "inventada" as never },
    ])
      await expect(
        f.editar("s-instagram", 1, cambios),
        JSON.stringify(cambios),
      ).rejects.toMatchObject({
        codigo: "validacion",
      });
    await expect(f.editar("no-existe", 1, { nombre: "X" })).rejects.toMatchObject({
      codigo: "no_existe",
    });
    expect((await f.obtener("s-instagram")).version).toBe(1);
  });

  it("desconectar es reversible, idempotente y sube la versión solo cuando cambia algo", async () => {
    const f = servidores();
    const a = await f.desconectar("s-instagram");
    expect(a).toMatchObject({ conectado: false, version: 2 });
    expect((await f.desconectar("s-instagram")).version).toBe(2);
    const b = await f.conectar("s-instagram");
    expect(b).toMatchObject({ conectado: true, version: 3 });
    expect((await f.conectar("s-instagram")).version).toBe(3);
  });

  it("conectar comprueba que responde: un servidor caído no se deja conectar", async () => {
    const f = servidores();
    await f.desconectar("s-ejemplo"); // el externo de ejemplo está sin conexión
    await expect(f.conectar("s-ejemplo")).rejects.toMatchObject({ codigo: "servidor" });
    expect((await f.obtener("s-ejemplo")).conectado).toBe(false);
  });

  it("un servidor desconectado no se comprueba ni se explora", async () => {
    const f = servidores();
    await f.desconectar("s-instagram");
    await expect(f.comprobar("s-instagram")).rejects.toMatchObject({ codigo: "estado" });
    await expect(f.herramientas("s-instagram")).rejects.toMatchObject({ codigo: "estado" });
    await expect(f.desconectar("no-existe")).rejects.toMatchObject({ codigo: "no_existe" });
  });

  describe("registrar un servidor propio", () => {
    const propio = (extra: object = {}) => ({
      nombre: "Mi Instagram",
      urlAdmin: "http://mcp:3001",
      tokenAdmin: "a".repeat(40),
      categoria: "social" as const,
      clave: "mi-clave",
      ...extra,
    });

    it("lo añade (con slug sacado del nombre) y sale en la lista con su categoría", async () => {
      const f = servidores();
      const s = await f.registrar(propio({ categoria: "notas" }));
      expect(s).toMatchObject({
        slug: "mi-instagram",
        origen: "platform",
        tipo: "approval-queue",
        categoria: "notas",
        conectado: true,
        version: 1,
        estado: "online",
      });
      expect((await f.listar()).map((x) => x.slug)).toContain("mi-instagram");
    });

    it("pide la contraseña, valida los datos y no deja repetir ni dar de alta un servidor caído", async () => {
      const f = servidores();
      await expect(f.registrar(propio({ clave: "" }))).rejects.toMatchObject({ codigo: "clave" });
      await expect(f.registrar(propio({ clave: "incorrecta" }))).rejects.toMatchObject({
        codigo: "clave",
      });
      for (const mal of [
        { nombre: " " },
        { tokenAdmin: "corto" },
        { slug: "Mal Slug" },
        { urlMcp: "http://mcp:3000" }, // sin su token
        { urlMcp: "http://mcp:3000", tokenMcp: "a".repeat(40) }, // igual que el de administración
      ])
        await expect(f.registrar(propio(mal)), JSON.stringify(mal)).rejects.toMatchObject({
          codigo: "validacion",
        });
      await expect(
        f.registrar(propio({ urlAdmin: "http://mcp-caido:3001" })),
      ).rejects.toMatchObject({
        codigo: "servidor_no_valido",
        detalle: { campo: "url", motivo: "unreachable" },
      });
      await f.registrar(propio());
      await expect(f.registrar(propio())).rejects.toMatchObject({ codigo: "estado" });
    });
  });

  it("los permisos por herramienta: sin política vale todo; con lista, solo esas; se reflejan en las herramientas", async () => {
    const f = servidores();
    expect(await f.politicaHerramientas("s-instagram")).toBeNull();
    expect((await f.herramientas("s-instagram")).every((h) => h.permitida)).toBe(true);
    expect(
      await f.fijarPoliticaHerramientas("s-instagram", [
        "get_scheduled_post_status",
        "get_scheduled_post_status",
      ]),
    ).toEqual(["get_scheduled_post_status"]);
    expect(await f.politicaHerramientas("s-instagram")).toEqual(["get_scheduled_post_status"]);
    expect((await f.herramientas("s-instagram")).map((h) => [h.nombre, h.permitida])).toEqual([
      ["schedule_instagram_post", false],
      ["get_scheduled_post_status", true],
    ]);
    // Lista vacía = ninguna; null = todas otra vez. La política de un servidor no afecta a la de otro.
    await f.fijarPoliticaHerramientas("s-instagram", []);
    expect((await f.herramientas("s-instagram")).every((h) => !h.permitida)).toBe(true);
    await f.fijarPoliticaHerramientas("s-instagram", null);
    expect((await f.herramientas("s-instagram")).every((h) => h.permitida)).toBe(true);
    await f.fijarPoliticaHerramientas("s-instagram", []);
    expect(await f.politicaHerramientas("s-ejemplo")).toBeNull();
    await expect(f.politicaHerramientas("no-existe")).rejects.toMatchObject({
      codigo: "no_existe",
    });
  });

  it("el impacto de eliminar dice las cifras de uno que responde y «no se sabe» (null) en uno caído", async () => {
    const f = servidores();
    expect(await f.impactoEliminar("s-instagram")).toMatchObject({ pendientes: 3, enCola: 1 });
    expect(await f.impactoEliminar("s-ejemplo")).toMatchObject({ pendientes: null, enCola: null });
    await expect(f.impactoEliminar("no-existe")).rejects.toMatchObject({ codigo: "no_existe" });
  });

  it("eliminar exige el nombre exacto (sin importar espacios alrededor) y quita el servidor de la lista", async () => {
    const f = servidores();
    await expect(f.eliminar("s-instagram", "otro nombre")).rejects.toMatchObject({
      codigo: "validacion",
    });
    expect((await f.listar()).map((s) => s.id)).toContain("s-instagram");
    await f.eliminar("s-instagram", "  Instagram RecuperaFit ");
    expect((await f.listar()).map((s) => s.id)).toEqual(["s-ejemplo"]);
    await expect(f.eliminar("s-instagram", "Instagram RecuperaFit")).rejects.toMatchObject({
      codigo: "no_existe",
    });
  });

  it("anuncia las herramientas de un servidor activo y ninguna de uno caído", async () => {
    const f = servidores();
    expect((await f.herramientas("s-instagram")).map((h) => h.nombre)).toEqual([
      "schedule_instagram_post",
      "get_scheduled_post_status",
    ]);
    expect(await f.herramientas("s-ejemplo")).toEqual([]);
  });

  it("reintentar un servidor caído: el primer intento sigue caído y el segundo reconecta", async () => {
    const f = servidores();
    expect((await f.comprobar("s-ejemplo")).estado).toBe("offline");
    const segundo = await f.comprobar("s-ejemplo");
    expect(segundo.estado).toBe("online");
    expect(segundo.herramientas).toBe(1);
  });

  it("añadir un servidor externo guarda la declaración con su dominio y un «slug» único", async () => {
    const f = servidores();
    const uno = await f.anadir(base);
    const dos = await f.anadir(base);
    expect(uno).toMatchObject({ origen: "external", tipo: "generic", slug: "mi-servidor" });
    expect(uno.declaracion?.host).toBe("mcp.otro-ejemplo.org");
    expect(dos.slug).toBe("mi-servidor-2");
    expect((await f.listar()).length).toBe(4);
  });

  it("sin declaración de confianza (casilla o contraseña) NO se guarda", async () => {
    const f = servidores();
    await expect(
      f.anadir({ ...base, confianza: { aceptada: false, clave: "x", idioma: "es" as const } }),
    ).rejects.toMatchObject({ codigo: "confianza" });
    await expect(
      f.anadir({ ...base, confianza: { aceptada: true, clave: "", idioma: "es" as const } }),
    ).rejects.toMatchObject({ codigo: "confianza" });
    await expect(
      f.anadir({
        ...base,
        confianza: { aceptada: true, clave: "incorrecta", idioma: "es" as const },
      }),
    ).rejects.toMatchObject({ codigo: "confianza" });
    expect((await f.listar()).length).toBe(2);
  });

  it("rechaza direcciones internas o sin HTTPS (protección anti-SSRF)", async () => {
    const f = servidores();
    for (const url of [
      "https://localhost/mcp",
      "https://192.168.1.5/mcp",
      "http://mcp.otro-ejemplo.org",
      "https://nas.local/mcp",
    ]) {
      await expect(f.anadir({ ...base, url }), url).rejects.toMatchObject({
        codigo: "url_no_permitida",
      });
    }
  });

  it("exige nombre y token", async () => {
    const f = servidores();
    await expect(f.anadir({ ...base, nombre: "  " })).rejects.toMatchObject({
      codigo: "validacion",
    });
    await expect(f.anadir({ ...base, token: "" })).rejects.toMatchObject({ codigo: "validacion" });
  });
});

describe("tokens de gateway de ejemplo", () => {
  it("crear devuelve el valor completo UNA sola vez; la lista solo guarda los datos del registro", async () => {
    const f = crearFuenteTokensMock({ latenciaMs: 0 });
    const creado = await f.crear("Mi portátil", "all");
    expect(creado.token).toMatch(/^jah_ejemplo_[0-9a-f]{32}$/);
    const lista = await f.listar();
    expect(lista[0]).toMatchObject({ nombre: "Mi portátil", estado: "active", ultimoUso: null });
    // Ningún campo del registro contiene el valor del token.
    expect(JSON.stringify(lista)).not.toContain(creado.token);
  });

  it("dos tokens nunca tienen el mismo valor", async () => {
    const f = crearFuenteTokensMock({ latenciaMs: 0 });
    expect((await f.crear("A", "all")).token).not.toBe((await f.crear("B", "all")).token);
  });

  it("borrar: solo un token revocado; el activo da «estado»; después ya no está", async () => {
    const f = crearFuenteTokensMock({ latenciaMs: 0 });
    await expect(f.borrar("t-portatil")).rejects.toMatchObject({ codigo: "estado" });
    await f.revocar("t-portatil");
    await f.borrar("t-portatil");
    expect((await f.listar()).some((t) => t.id === "t-portatil")).toBe(false);
    await expect(f.borrar("t-portatil")).rejects.toMatchObject({ codigo: "no_existe" });
  });

  it("revocar cambia el estado; el nombre es obligatorio", async () => {
    const f = crearFuenteTokensMock({ latenciaMs: 0 });
    expect((await f.revocar("t-portatil")).estado).toBe("revoked");
    await expect(f.revocar("no-existe")).rejects.toMatchObject({ codigo: "no_existe" });
    await expect(f.crear("   ", "all")).rejects.toMatchObject({ codigo: "validacion" });
  });
});

describe("catálogo de ejemplo", () => {
  it("solo contiene el servidor multiuso: el de Instagram del titular es privado y no está", async () => {
    const lista = await crearFuenteCatalogoMock(0).listar();
    const todos = lista.flatMap((s) => s.servidores);
    expect(todos.map((e) => e.id)).toEqual(["c-multiuso"]);
    expect(todos[0]).toMatchObject({ configurable: true, ejemplo: true, activado: false });
    expect(JSON.stringify(lista)).not.toMatch(/RecuperaFit/);
  });

  it("activar marca el servidor como activado; uno inexistente da error", async () => {
    const f = crearFuenteCatalogoMock(0);
    const tras = await f.activar("c-multiuso", "Tienda");
    expect(tras.secciones[0]?.servidores[0]?.activado).toBe(true);
    expect(tras.servidorId).toBeNull();
    await expect(f.activar("no-existe", "x")).rejects.toMatchObject({ codigo: "no_existe" });
  });

  it("el multiuso pide un nombre de 1 a 40 caracteres y no admite repetidos (sin mayúsculas)", async () => {
    const f = crearFuenteCatalogoMock(0);
    await expect(f.activar("c-multiuso", "  ")).rejects.toMatchObject({ codigo: "validacion" });
    await expect(f.activar("c-multiuso", "x".repeat(41))).rejects.toMatchObject({
      codigo: "validacion",
    });
    await f.activar("c-multiuso", "Tienda");
    await expect(f.activar("c-multiuso", "TIENDA")).rejects.toMatchObject({ codigo: "estado" });
    await expect(f.activar("c-multiuso", "Blog")).resolves.toBeDefined();
  });
});
