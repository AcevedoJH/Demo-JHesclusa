# JAHesclusa (aplicación)

Código de la **aplicación** (panel web). Repositorio **independiente** (lo crea y versiona el titular).
Esta carpeta es una de las tres del proyecto; el diseño, las reglas y la maqueta están en
`../planificacion-proyecto/` (empezar por su `README.md`; plan del frontend en el doc 25).

## Estado

**Fase FE-1 (fundamentos visuales) hecha:** tokens y componentes portados de la maqueta, tema
claro/oscuro sin parpadeo, idioma ES/EN, componentes base, pantalla de acceso (`/login`) y galería de
componentes (`/dev/componentes`, solo en desarrollo). **Todo con datos de ejemplo: aún no hay backend.**

## Reglas del proyecto

- Código **comentado para un programador junior** (breve, por bloque: qué hace y por qué).
- **Coste cero**: dependencias mínimas y gratuitas.
- Los commits y envíos los hace el titular; Cloudflare lo gestiona solo el titular.

## Comandos (necesita Node 22)

| Comando                       | Para qué                                                                           |
| ----------------------------- | ---------------------------------------------------------------------------------- |
| `npm install`                 | Instala las dependencias                                                           |
| `npm run dev`                 | Arranca en modo desarrollo (http://localhost:3000)                                 |
| `npm run build` y `npm start` | Compila y arranca la versión de producción                                         |
| `npm run typecheck`           | Comprueba los tipos (TypeScript estricto)                                          |
| `npm run lint`                | Revisa el código con ESLint                                                        |
| `npm test`                    | Pruebas unitarias y de componentes (Vitest)                                        |
| `npm run e2e`                 | Pruebas de navegador (Playwright con el Chrome del sistema; antes `npm run build`) |
| `npm run check`               | Tipos + lint + pruebas                                                             |
| `npm run format`              | Da formato al código (Prettier)                                                    |

## Estructura (`src/`)

- `app/` — pantallas (rutas de Next.js). `(publico)/` acceso y legales; `dev/` solo desarrollo.
- `componentes/ui/` — piezas reutilizables (botón, tarjeta, campo, etiqueta, alerta, modal, pestañas, avisos).
- `componentes/estructura/` — marco de la app (marca, pie legal, selectores de tema e idioma).
- `estilos/` — `tokens.css` (único sitio con colores y medidas), `componentes.css`, `app.css`.
- `i18n/` — textos en español e inglés (`es.ts`, `en.ts`) y proveedor de idioma y tema.
- `servidor/` — lógica de negocio **sin importar nada de Next.js** (ADR-022); vacía hasta el backend.
- `lib/` — utilidades. `pruebas/` — pruebas unitarias.
