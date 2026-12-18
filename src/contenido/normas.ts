/**
 * SINGLE registry of rules cited in the legal pages.
 * Owner's rule: every time a legal text cites a law, the name is a direct
 * link to the official text (BOE or EUR-Lex). Texts ALWAYS use this registry,
 * never hand-written links. Verify the links when publishing.
 */

export interface Norma {
  /** Name shown to the reader. */
  nombre: string;
  /** Official address of the rule's text. */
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

/** Valid keys of the registry (so the compiler warns if one that does not exist is cited). */
export type ClaveNorma = keyof typeof NORMAS;
