// @vitest-environment node
// Aislamiento de la salida de red (BE-6, paso 6.9): el cortafuegos del despliegue y la guardia del código no pueden
// separarse, y los dos compose tienen que declarar la red de salida con la misma dirección que usa el script.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rangosIpv4NoPublicos } from "@/servidor/seguridad/direccionesIp";

const RAIZ = process.cwd();
const guion = join(RAIZ, "despliegue", "aplicar-aislamiento.sh");
const simular = (entorno: Record<string, string> = {}) =>
  execFileSync("bash", [guion, "--simular"], {
    encoding: "utf8",
    env: { ...process.env, SALIDA_SUBNET: "", ...entorno },
  });

describe("aplicar-aislamiento.sh --simular", () => {
  it("descarta EXACTAMENTE los rangos no públicos de la guardia del código (ni uno más, ni uno menos)", () => {
    const descartados = [...simular().matchAll(/-A JHESCLUSA-SALIDA -d (\S+\/\d+) -j DROP/g)].map(
      (m) => m[1],
    );
    expect(descartados.sort()).toEqual(rangosIpv4NoPublicos().sort());
  });

  it("deja pasar las respuestas y el DNS ANTES de descartar, y cierra el acceso al propio servidor", () => {
    const salida = simular().split("\n");
    const primeraRegla = salida.findIndex((l) => l.includes("-A JHESCLUSA-SALIDA"));
    const primerDrop = salida.findIndex(
      (l) => l.includes("-A JHESCLUSA-SALIDA") && l.includes("DROP"),
    );
    expect(salida[primeraRegla]).toContain("ESTABLISHED,RELATED");
    // Toda regla de DNS está antes del primer DROP de rangos.
    salida.forEach((l, i) => {
      if (l.includes("--dport 53")) expect(i).toBeLessThan(primerDrop);
    });
    expect(salida).toContain("iptables -A JHESCLUSA-ENTRADA -j DROP");
    expect(salida.some((l) => /^iptables -I INPUT 1 -s \S+ -j JHESCLUSA-ENTRADA$/.test(l))).toBe(
      true,
    );
    expect(
      salida.some((l) => /^iptables -I DOCKER-USER 1 -s \S+ -j JHESCLUSA-SALIDA$/.test(l)),
    ).toBe(true);
  });

  it("usa la red indicada y rechaza una que no sea una red", () => {
    expect(simular({ SALIDA_SUBNET: "10.77.0.0/24" })).toContain("-s 10.77.0.0/24 ");
    expect(() => simular({ SALIDA_SUBNET: "no-es-una-red" })).toThrow();
  });
});

describe("docker-compose", () => {
  it.each(["docker-compose.yml", "despliegue/docker-compose.yml"])(
    "%s: el panel sale SOLO por la red «salida», con la dirección del script, y mcp_internal es externa",
    (f) => {
      const t = readFileSync(join(RAIZ, f), "utf8");
      expect(t).toMatch(/networks:\n(\s+- \w+\n|\s+#.*\n)*\s+- salida\n/);
      expect(t).toContain("subnet: ${SALIDA_SUBNET:-172.29.250.0/24}");
      expect(t).toMatch(/salida:\n\s+driver: bridge\n\s+enable_ipv6: false/);
      expect(t).toMatch(/mcp_internal:\n\s+external: true/);
      expect(t).toContain("docker network create --internal mcp_internal");
    },
  );

  it("el script y el compose usan la misma red por defecto", () => {
    expect(simular()).toContain("Red de salida del panel: 172.29.250.0/24");
  });
});
