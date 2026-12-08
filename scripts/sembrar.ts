/**
 * Script de administración: crea al titular, restablece su contraseña (emergencia) y registra servidores MCP. Se ejecuta DENTRO del contenedor
 * del panel (ver la guía del doc 08):
 *
 *   docker compose run --rm -it panel node dist-scripts/sembrar.mjs titular --correo … --nombre …
 *
 * Se empaqueta con esbuild (`npm run build:scripts`) en `dist-scripts/sembrar.mjs`.
 */
import { readFile } from "node:fs/promises";
import { leerArgumentos } from "../src/servidor/cli/argumentos";
import {
  AYUDA,
  comandoRestablecerClave,
  comandoRotarTokenMcp,
  comandoServidor,
  comandoTitular,
  comandoTokenInstagram,
  comandoVerificarDeclaraciones,
  type EntornoCli,
} from "../src/servidor/cli/comandos";
import { claveSello } from "../src/servidor/confianza/sello";
import { crearAuth } from "../src/servidor/auth/auth";
import { iniciarBase } from "../src/servidor/bootstrap";

/** Lee una línea del teclado SIN mostrarla (contraseñas y tokens no deben quedar en pantalla ni en el historial). */
function leerOculto(pregunta: string): Promise<string> {
  return new Promise((resolver, rechazar) => {
    if (!process.stdin.isTTY) {
      return rechazar(
        new Error(
          "Sin terminal para pedir el secreto: usa --clave-file o --token-file (o ejecuta con -it)",
        ),
      );
    }
    process.stdout.write(`${pregunta}: `);
    const entrada = process.stdin;
    entrada.setRawMode(true);
    entrada.resume();
    entrada.setEncoding("utf8");
    let valor = "";
    const alPulsar = (tecla: string) => {
      for (const c of tecla) {
        if (c === "\r" || c === "\n") {
          entrada.setRawMode(false);
          entrada.pause();
          entrada.off("data", alPulsar);
          process.stdout.write("\n");
          return resolver(valor);
        }
        if (c === "\u0003") {
          entrada.setRawMode(false);
          process.stdout.write("\n");
          return rechazar(new Error("Cancelado"));
        }
        if (c === "\u007f" || c === "\b") valor = valor.slice(0, -1);
        else valor += c;
      }
    };
    entrada.on("data", alPulsar);
  });
}

async function principal(): Promise<number> {
  const a = leerArgumentos(process.argv.slice(2));
  if (
    a.comando !== "titular" &&
    a.comando !== "servidor" &&
    a.comando !== "restablecer-clave" &&
    a.comando !== "token-instagram" &&
    a.comando !== "rotar-token-mcp" &&
    a.comando !== "verificar-declaraciones"
  ) {
    console.log(AYUDA);
    return a.comando === undefined ? 0 : 1;
  }
  const base = await iniciarBase();
  try {
    // El mismo BETTER_AUTH_SECRET que usa el panel (si no, las cookies y el 2FA no coincidirían).
    const secretoAuth = await base.proveedor.obtener("BETTER_AUTH_SECRET");
    const entorno: EntornoCli = {
      bd: base.bd,
      boveda: base.boveda,
      secreto: async (etiqueta, fichero) =>
        fichero ? (await readFile(fichero, "utf8")).replace(/[\r\n]+$/, "") : leerOculto(etiqueta),
      authConAltas: () =>
        crearAuth({
          bd: base.bd,
          secreto: secretoAuth,
          urlBase: base.config.APP_URL,
          permitirAltas: true,
        }),
      claveSello: claveSello(secretoAuth),
      decir: (l) => console.log(l),
    };
    if (a.comando === "titular") await comandoTitular(entorno, a);
    else if (a.comando === "restablecer-clave") await comandoRestablecerClave(entorno, a);
    else if (a.comando === "token-instagram") await comandoTokenInstagram(entorno, a);
    else if (a.comando === "rotar-token-mcp") await comandoRotarTokenMcp(entorno, a);
    else if (a.comando === "verificar-declaraciones")
      await comandoVerificarDeclaraciones(entorno, a);
    else await comandoServidor(entorno, a);
    return 0;
  } catch (e) {
    console.error(`✗ ${e instanceof Error ? e.message : "Error desconocido"}`);
    return 1;
  } finally {
    await base.cerrar();
  }
}

principal().then((codigo) => process.exit(codigo));
