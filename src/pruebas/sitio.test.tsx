// Public site tests: home page, documentation, tutorials and content rules.
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Proveedores } from "@/componentes/estructura/Proveedores";
import {
  IndiceDocs,
  IndiceTutoriales,
  PaginaDocumentacion,
  PaginaTutorial,
} from "@/componentes/sitio/PaginaDocs";
import { Portada } from "@/componentes/sitio/Portada";
import { crearFuenteDatosMock } from "@/datos/mock";
import { ARTICULOS_AYUDA } from "@/contenido/ayuda";
import {
  DOCUMENTACION,
  ESQUEMA_PROTECCION,
  ETIQUETAS_PORTADA,
  SECCIONES_DOCS,
  TUTORIALES_PUBLICOS,
} from "@/contenido/sitio";

function renderizar(ui: React.ReactNode) {
  return render(<Proveedores fuente={crearFuenteDatosMock(0)}>{ui}</Proveedores>);
}

describe("cabecera con la sesión abierta", () => {
  it("«Ir al panel» más el avatar y el nombre, que abren el menú de la cuenta", async () => {
    sessionStorage.setItem(
      "jah-sesion-demo",
      JSON.stringify({
        correo: "ana@ejemplo.com",
        nombre: "Ana",
        avatar: "p01",
        rol: "user",
        permisos: [],
      }),
    );
    renderizar(<Portada />);
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    expect(await within(nav).findByRole("link", { name: "Ir al panel" })).toHaveAttribute(
      "href",
      "/inbox",
    );
    expect(within(nav).queryByRole("link", { name: "Iniciar sesión" })).toBeNull();
    const boton = within(nav).getByRole("button", { name: "Menú de usuario: Ana" });
    expect(boton).toHaveTextContent("Ana");
    expect(boton.querySelector("svg")).not.toBeNull(); // the chosen avatar
    expect(boton).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(boton);
    const menu = screen.getByTestId("menu-usuario");
    expect(within(menu).getByRole("link", { name: "Mi cuenta" })).toHaveAttribute(
      "href",
      "/settings/account",
    );
    expect(within(menu).getByRole("link", { name: "Preferencias" })).toHaveAttribute(
      "href",
      "/settings/preferences",
    );
    expect(within(menu).getByRole("link", { name: "Mis servidores MCP" })).toHaveAttribute(
      "href",
      "/servers",
    );
    expect(within(menu).getByRole("button", { name: "Cerrar sesión" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByTestId("menu-usuario")).toBeNull();
    sessionStorage.clear();
  });
});

describe("portada", () => {
  it("muestra el título, el menú y los dos botones de entrada, y la demo aún no es un enlace", () => {
    renderizar(<Portada />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Tu agente propone. Tú decides." }),
    ).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    expect(within(nav).getByRole("link", { name: "Documentación" })).toHaveAttribute(
      "href",
      "/docs",
    );
    expect(within(nav).getByRole("link", { name: "Aprender" })).toHaveAttribute(
      "href",
      "/aprender",
    );
    expect(within(nav).getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
      "href",
      "/login",
    );
    // "Demo" leads to the provisional /demo page, without the "Coming soon" label.
    expect(within(nav).getByRole("link", { name: "Demo" })).toHaveAttribute("href", "/demo");
    expect(within(nav).queryByText(/Próximamente/)).not.toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Sobre nosotros" })).toHaveAttribute(
      "href",
      "/about",
    );
  });

  it("el esquema del flujo tiene nombre accesible y la portada no carga nada de terceros", () => {
    const { container } = renderizar(<Portada />);
    expect(screen.getByRole("img", { name: "Flujo de una acción" })).toBeInTheDocument();
    expect(container.querySelector("script[src], iframe, img[src^='http']")).toBeNull();
  });

  it("muestra los servicios previstos como «Próximamente» y una hoja de ruta sin fechas", () => {
    renderizar(<Portada />);
    const principal = within(screen.getByRole("main"));
    expect(principal.getByRole("heading", { name: "Hoja de ruta" })).toBeInTheDocument();
    const hoja = document.querySelector("#hoja-de-ruta")?.textContent ?? "";
    expect(hoja).not.toMatch(/\b20\d{2}\b/);
    // Several phases (not three giant cards) and of the three states, each with its written label.
    const fases = document.querySelectorAll("#hoja-de-ruta .sitio-linea > .fase");
    expect(fases.length).toBeGreaterThanOrEqual(8);
    for (const e of ["hoy", "preparacion", "despues"])
      expect(document.querySelectorAll(`#hoja-de-ruta .fase.${e}`).length).toBeGreaterThan(0);
    for (const t of ["Disponible hoy", "En preparación", "Después (ideas)"])
      expect(hoja).toContain(t);
    expect(screen.getByRole("img", { name: "Flujo de una acción" }).textContent).toMatch(
      /Correo electrónico[\s\S]*Próximamente/,
    );
  });

  it("el menú móvil se abre y se cierra con el botón", async () => {
    const usuario = userEvent.setup();
    renderizar(<Portada />);
    const boton = screen.getByRole("button", { name: /Menú/ });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    await usuario.click(boton);
    expect(screen.getByRole("button", { name: /Cerrar/ })).toHaveAttribute("aria-expanded", "true");
  });

  it("el menú móvil desplegado se cierra al tocar fuera y con Escape", async () => {
    const usuario = userEvent.setup();
    renderizar(<Portada />);
    await usuario.click(screen.getByRole("button", { name: /Menú/ }));
    expect(screen.getByRole("button", { name: /Cerrar/ })).toHaveAttribute("aria-expanded", "true");
    // Touching outside the header (in the content) closes it.
    await usuario.click(screen.getByRole("main"));
    expect(screen.getByRole("button", { name: /Menú/ })).toHaveAttribute("aria-expanded", "false");
    // With Escape too.
    await usuario.click(screen.getByRole("button", { name: /Menú/ }));
    await usuario.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /Menú/ })).toHaveAttribute("aria-expanded", "false");
  });
});

describe("documentación y tutoriales", () => {
  it("el índice de documentación lista todas las páginas y cada una se abre con sus secciones", () => {
    renderizar(<IndiceDocs />);
    const principal = within(screen.getByRole("main"));
    for (const d of DOCUMENTACION) {
      expect(principal.getByRole("link", { name: d.titulo.es })).toHaveAttribute(
        "href",
        `/docs/${d.slug}`,
      );
    }
  });

  it("una página de documentación muestra su título y una desconocida avisa", () => {
    const { unmount } = renderizar(<PaginaDocumentacion slug="como-funciona" />);
    expect(screen.getByRole("heading", { level: 1, name: "Cómo funciona" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThan(1);
    unmount();
    renderizar(<PaginaDocumentacion slug="no-existe" />);
    expect(screen.getByText(/No hemos encontrado/)).toBeInTheDocument();
  });

  it("los tutoriales públicos son artículos de la Ayuda que no son de administración", () => {
    for (const id of TUTORIALES_PUBLICOS) {
      const a = ARTICULOS_AYUDA.find((x) => x.id === id);
      expect(a, id).toBeDefined();
      expect(a?.requiere, id).toBeUndefined();
    }
    renderizar(<IndiceTutoriales />);
    expect(
      screen.getByRole("link", { name: "Conectar tu agente (Claude Code y Codex)" }),
    ).toHaveAttribute("href", "/aprender/conectar-claude-code");
    expect(screen.queryByText(/Invitar a personas|Moderación/)).not.toBeInTheDocument();
  });

  it("un tutorial muestra su título y sus párrafos", () => {
    renderizar(<PaginaTutorial slug="conectar-claude-code" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Conectar tu agente (Claude Code y Codex)" }),
    ).toBeInTheDocument();
  });
});

describe("enlazado interno: portada → aprender → panel (2026-12-12)", () => {
  it("cada tarjeta de la portada tiene su enlace «Más información» a un tutorial que existe, y la tarjeta entera no es un enlace", () => {
    const { container } = renderizar(<Portada />);
    const tarjetas = [
      ...ETIQUETAS_PORTADA.pasos.map((x) => x.tutorial),
      ...ETIQUETAS_PORTADA.funciones.map((x) => x.tutorial),
    ];
    for (const id of tarjetas) expect(TUTORIALES_PUBLICOS, id).toContain(id);
    const enlaces = screen.getAllByRole("link", { name: "Más información" });
    expect(enlaces).toHaveLength(tarjetas.length);
    expect(enlaces[0]).toHaveAttribute("href", "/aprender/conectar-claude-code");
    for (const li of container.querySelectorAll(".sitio-pasos > li, .sitio-rejilla > li"))
      expect(li.closest("a")).toBeNull();
  });

  it("el tutorial lleva al panel; sin sesión, pasando por el acceso y con vuelta", () => {
    renderizar(<PaginaTutorial slug="tokens-gateway" />);
    expect(screen.getByTestId("tuto-ir-panel")).toHaveAttribute(
      "href",
      "/login?volver=%2Fsettings%2Ftokens",
    );
    expect(screen.getByText(/primero te pediremos que entres/)).toBeInTheDocument();
  });

  it("pinta los pasos numerados y propone otros tutoriales para seguir", () => {
    renderizar(<PaginaTutorial slug="conectar-claude-code" />);
    expect(screen.getByRole("heading", { name: "Paso a paso" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(3);
    expect(screen.getByRole("heading", { name: "Sigue aprendiendo" })).toBeInTheDocument();
  });
});

describe("esquema de protección y página «Seguridad y privacidad» (2026-12-12)", () => {
  it("la portada enlaza, justo bajo el esquema, a la página de seguridad y privacidad", () => {
    renderizar(<Portada />);
    expect(screen.getByRole("link", { name: /Cómo se protege lo que hay detrás/ })).toHaveAttribute(
      "href",
      "/docs/seguridad-y-privacidad",
    );
  });

  it("la página empieza por el esquema y sus secciones son desplegables, cerradas al principio", async () => {
    const usuario = userEvent.setup();
    renderizar(<PaginaDocumentacion slug="seguridad-y-privacidad" />);
    expect(
      screen.getByRole("heading", { name: "Cómo se protege lo que hay detrás" }),
    ).toBeInTheDocument();
    const boton = screen.getByRole("button", { name: /Tu acceso, paso a paso/ });
    expect(boton).toHaveAttribute("aria-expanded", "false");
    await usuario.click(boton);
    expect(boton).toHaveAttribute("aria-expanded", "true");
    await usuario.click(screen.getByRole("button", { name: "Abrir todo" }));
    expect(screen.getByRole("button", { name: "Cerrar todo" })).toBeInTheDocument();
  });

  it("el esquema no menciona accesos de administración ni lo que está en preparación", () => {
    const t = JSON.stringify([ESQUEMA_PROTECCION.cadena, ESQUEMA_PROTECCION.bandas]);
    expect(t).not.toMatch(/administraci|preparaci|Copias cifradas, vigiladas/i);
  });

  it("NO da pistas a atacantes: ni proveedores, ni nombres de componentes, ni alojamiento, ni recuentos", () => {
    const texto = JSON.stringify(ESQUEMA_PROTECCION);
    expect(texto).not.toMatch(
      /Cloudflare|Worker|R2\b|Brevo|Resend|Docker|Postgre|Next|Node|GitHub|GHCR|KeePass|age\b|argon|AES|HMAC|SHA|túnel|tunnel|puerto|port\b|red interna|VPS|servidor propio|\bIP\b|\d+\s*(secretos|servicios|componentes|workers)/i,
    );
    // Concepts only: each element is a short sentence.
    for (const n of [...ESQUEMA_PROTECCION.cadena, ...ESQUEMA_PROTECCION.bandas]) {
      expect(n.linea.es.length).toBeLessThan(60);
    }
  });
});

describe("reglas de contenido del sitio público (doc 35 §5 y §8)", () => {
  const todo = JSON.stringify([ETIQUETAS_PORTADA, DOCUMENTACION]);
  it("tiene los mismos textos en español e inglés (nada vacío)", () => {
    for (const d of DOCUMENTACION) {
      expect(d.titulo.es && d.titulo.en && d.resumen.es && d.resumen.en).toBeTruthy();
      for (const s of d.secciones) {
        expect(s.titulo.es && s.titulo.en && s.texto.es && s.texto.en).toBeTruthy();
      }
    }
  });
  it("no promete lo que no se puede prometer", () => {
    expect(todo).not.toMatch(/open[ -]source|código abierto/i);
    expect(todo).not.toMatch(/\b\d+\s*(usuarios|users)\b/i);
    // Nothing operational: no networks, ports, internal addresses or infrastructure tools.
    expect(todo).not.toMatch(/iptables|172\.\d+\.\d+\.\d+|127\.0\.0\.1|localhost|:\d{4}\b/);
    expect(todo).not.toMatch(/Cloudflare|Docker|PostgreSQL/);
  });
  it("no cita a ninguna persona ni datos del titular escritos a mano", () => {
    expect(todo).not.toMatch(/Javier|12345678|Ejemplo|acevedojavier/);
  });
});

describe("organización de la documentación (doc 35 §8.1)", () => {
  const idsSecciones = SECCIONES_DOCS.map((x) => x.id) as string[];
  const slugs = DOCUMENTACION.map((d) => d.slug);

  it("cada página pertenece a una sección existente y cada sección tiene páginas", () => {
    for (const d of DOCUMENTACION) expect(idsSecciones).toContain(d.seccion);
    for (const id of idsSecciones) expect(DOCUMENTACION.some((d) => d.seccion === id)).toBe(true);
  });

  it("los enlaces internos de la documentación apuntan a páginas y tutoriales que existen", () => {
    const texto = JSON.stringify(DOCUMENTACION.flatMap((d) => d.secciones));
    for (const m of texto.matchAll(/\]\(\/docs\/([a-z-]+)\)/g)) expect(slugs).toContain(m[1]);
    for (const m of texto.matchAll(/\]\(\/aprender\/([a-z-]+)\)/g))
      expect(TUTORIALES_PUBLICOS).toContain(m[1]);
    for (const d of DOCUMENTACION)
      for (const r of d.recetas ?? []) expect(TUTORIALES_PUBLICOS).toContain(r);
  });

  it("el índice agrupa por secciones y el buscador filtra", async () => {
    const usuario = userEvent.setup();
    renderizar(<IndiceDocs />);
    const principal = within(screen.getByRole("main"));
    for (const sec of SECCIONES_DOCS)
      expect(principal.getByRole("heading", { level: 2, name: sec.titulo.es })).toBeInTheDocument();
    await usuario.type(principal.getByRole("searchbox"), "glosario");
    expect(principal.getByRole("link", { name: "Glosario" })).toBeInTheDocument();
    expect(principal.queryByRole("link", { name: "Qué es JHesclusa" })).not.toBeInTheDocument();
    await usuario.clear(principal.getByRole("searchbox"));
    await usuario.type(principal.getByRole("searchbox"), "zzzzqqq");
    expect(principal.getByText(/No hay páginas/)).toBeInTheDocument();
  });

  it("una página muestra menú lateral, receta enlazada y anterior/siguiente", () => {
    renderizar(<PaginaDocumentacion slug="instagram" />);
    const lateral = screen.getByRole("navigation", { name: "Secciones de la documentación" });
    expect(within(lateral).getByRole("link", { name: "Glosario" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Aprobar o rechazar publicaciones" })).toHaveAttribute(
      "href",
      "/aprender/aprobar-publicaciones",
    );
    expect(screen.getByRole("link", { name: /Siguiente:/ })).toBeInTheDocument();
  });

  it("un tutorial enlaza de vuelta a la documentación que lo explica", () => {
    renderizar(<PaginaTutorial slug="tokens-gateway" />);
    expect(screen.getByRole("link", { name: "Agentes y tokens de gateway" })).toHaveAttribute(
      "href",
      "/docs/agentes-y-tokens",
    );
  });
});

describe("portada viva (2026-12-17)", () => {
  it("la órbita de servicios tiene nombre accesible y el centro es el avatar robot, no un recurso externo", () => {
    const { container } = renderizar(<Portada />);
    const orbita = screen.getByRole("img", { name: /JHesclusa en el centro/ });
    expect(orbita.querySelector("image")).toHaveAttribute("href", "/avatares/jh2.webp");
    expect(orbita.textContent).toMatch(/Correo electrónico[\s\S]*Próximamente/);
    // Background, waves, packets, halo and "✓ approved" are decorative: the screen reader does not read them.
    expect(container.querySelector(".portada-fondo")).toHaveAttribute("aria-hidden", "true");
    const ondas = container.querySelectorAll(".portada-onda");
    expect(ondas.length).toBeGreaterThanOrEqual(4);
    for (const o of ondas) expect(o).toHaveAttribute("aria-hidden", "true");
    for (const el of container.querySelectorAll(
      ".diagrama-paquete, .diagrama-halo, .diagrama-aprobado",
    ))
      expect(el).toHaveAttribute("aria-hidden", "true");
    // Mobile notices show their two channels (Telegram and ntfy) in the diagram, in the orbit and in the text.
    expect(screen.getByRole("img", { name: "Flujo de una acción" }).textContent).toContain(
      "Telegram / ntfy",
    );
    expect(orbita.textContent).toContain("Telegram / ntfy");
    expect(screen.getByText(/avisos al móvil por Telegram o ntfy/)).toBeInTheDocument();
    // Two packets, towards the first two available services.
    expect(container.querySelectorAll(".diagrama-paquete")).toHaveLength(2);
  });

  it("la barra de luz de la hoja de ruta va fuera de la lista (un <ol> solo admite <li>) y los ids no se repiten", () => {
    const { container } = renderizar(<Portada />);
    const lista = container.querySelector("#hoja-de-ruta .sitio-linea");
    expect(lista).not.toBeNull();
    for (const hijo of lista?.children ?? []) expect(hijo.tagName).toBe("LI");
    expect(container.querySelector(".sitio-linea-marco > .portada-progreso")).not.toBeNull();
    const ids = [...container.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("las imágenes de sección van en «Cómo funciona», «Principios» y el cierre", () => {
    renderizar(<Portada />);
    expect(document.querySelector("#como-funciona")).toHaveClass("portada-img-esclusa");
    expect(
      screen.getByRole("heading", { level: 2, name: "Principios" }).closest("section"),
    ).toHaveClass("portada-img-escudo");
    expect(document.querySelector(".sitio-fin")).toHaveClass("portada-final");
  });
});
