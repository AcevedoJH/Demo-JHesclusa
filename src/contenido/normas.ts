/**
 * Registro ÚNICO de normas citadas en las páginas legales (doc 10, sección 15).
 * Regla del titular: cada vez que un texto legal cita una ley, el nombre es un enlace
 * directo al texto oficial (BOE o EUR-Lex). Los textos usan SIEMPRE este registro,
 * nunca enlaces escritos a mano. Verificar los enlaces al publicar (doc 10 §15).
 */

export interface Norma {
  /** Nombre que se muestra al lector. */
  nombre: string;
  /** Dirección oficial del texto de la norma. */
  url: string;
}

export const NORMAS = {
  rgpd: {
    nombre: "RGPD (Reglamento (UE) 2016/679)",
    url: "https://eur-lex.europa.eu/eli/reg/2016/679/oj/spa",
  },
  lopdgdd: {
    nombre: "LOPDGDD (Ley Orgánica 3/2018)",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673",
  },
  lssi: {
    nombre: "LSSI-CE (Ley 34/2002)",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758",
  },
  eprivacy: {
    nombre: "Directiva ePrivacy (2002/58/CE)",
    url: "https://eur-lex.europa.eu/eli/dir/2002/58/oj/spa",
  },
  dsa: {
    nombre: "DSA (Reglamento (UE) 2022/2065)",
    url: "https://eur-lex.europa.eu/eli/reg/2022/2065/oj/spa",
  },
  ia: {
    nombre: "Reglamento de IA (UE) 2024/1689",
    url: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj/spa",
  },
  accesibilidad: {
    nombre: "Acta Europea de Accesibilidad (Directiva (UE) 2019/882)",
    url: "https://eur-lex.europa.eu/eli/dir/2019/882/oj/spa",
  },
  ley11_2023: {
    nombre: "Ley 11/2023, de 8 de mayo (accesibilidad de productos y servicios)",
    url: "https://www.boe.es/eli/es/l/2023/05/08/11",
  },
  trlgdcu: {
    nombre: "TRLGDCU (Real Decreto Legislativo 1/2007)",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555",
  },
  condicionesGenerales: {
    nombre: "Ley 7/1998 de condiciones generales de la contratación",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-1998-8789",
  },
  publicidad: {
    nombre: "Ley General de Publicidad (Ley 34/1988)",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-1988-26156",
  },
  competenciaDesleal: {
    nombre: "Ley de Competencia Desleal (Ley 3/1991)",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-1991-628",
  },
  trlpi: {
    nombre: "TRLPI (Real Decreto Legislativo 1/1996)",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-1996-8930",
  },
  marcas: {
    nombre: "Ley de Marcas (Ley 17/2001)",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-2001-23093",
  },
  eidas: {
    nombre: "eIDAS (Reglamento (UE) 910/2014)",
    url: "https://eur-lex.europa.eu/eli/reg/2014/910/oj/spa",
  },
  confianza: {
    nombre: "Ley 6/2020 de servicios electrónicos de confianza",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-2020-14046",
  },
  codigoPenal: {
    nombre: "Código Penal (Ley Orgánica 10/1995)",
    url: "https://www.boe.es/buscar/act.php?id=BOE-A-1995-25444",
  },
} as const satisfies Record<string, Norma>;

/** Claves válidas del registro (para que el compilador avise si se cita una que no existe). */
export type ClaveNorma = keyof typeof NORMAS;
