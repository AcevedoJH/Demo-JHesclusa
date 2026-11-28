# JAHesclusa

[🇬🇧 English (por defecto)](README.md) · 🇪🇸 Español

Panel web para **conectar y supervisar servidores MCP** y para **revisar, editar y aprobar** lo que un
agente de IA (Claude Code) propone publicar. Nada se publica hasta que una persona lo aprueba. Repositorio
privado; el diseño, las reglas y la maqueta viven fuera de él, en `../planificacion-proyecto/` (empezar por
su `README.md`; plan del frontend en el documento 25).

> **Estado actual:** primero se construye el **frontend, con datos de ejemplo** (aún sin backend). El
> backend real (login, base de datos, gateway) sigue sus propias fases cuando la interfaz esté aprobada.

## Lista de progreso

Las casillas se van marcando a medida que se completa el trabajo. Las fases del frontend (**FE-n**) siguen
el doc 25; las fases del proyecto siguen el doc 07.

### Frontend (este repositorio)

- [x] **FE-1 — Fundamentos visuales**
  - [x] Next.js + TypeScript estricto, lint, formato y scripts de calidad
  - [x] Estilos de la maqueta portados sin cambiar valores (`tokens.css`, `componentes.css`, `app.css`)
  - [x] Tema claro / oscuro / sistema sin parpadeo
  - [x] Interfaz en español e inglés (diccionarios tipados, paridad comprobada con una prueba)
  - [x] Componentes base (botón, tarjeta, campo, etiqueta, alerta, pestañas, modal accesible, avisos…)
  - [x] Pantalla de acceso y galería de componentes (solo desarrollo)
- [x] **FE-2 — Pantallas públicas y de acceso**
  - [x] Registro con invitación (enlace + código, edad ≥ 18, bloqueo a los 5 intentos)
  - [x] Cuenta suspendida temporalmente (avisos 1/2/3) con formulario de declaración
  - [x] Páginas legales (ES/EN) con enlace directo a cada ley citada
  - [x] Pantallas 404 y de error inesperado, fuente de datos de ejemplo y modo demo
- [x] **FE-3 — Estructura del panel y bandeja de aprobación**
  - [x] Barra lateral, cabecera, menú móvil accesible, «saltar al contenido», sesión simulada y rutas protegidas
  - [x] Bandeja: contadores, filtros, lista, vista previa tipo Instagram, editar, aprobar / aprobar ya / rechazar
  - [x] Conflictos de edición (control de versión) sin perder lo escrito, y tiempo real
  - [x] Historial y alineación con el contrato real del servidor MCP (v1.1.0)
- [x] **FE-4 — Servidores, catálogo y tokens**
  - [x] Lista de servidores con insignia Plataforma / Externo y estado
  - [x] Añadir un servidor con el aviso de confianza y la declaración firmada (con contraseña)
  - [x] Explorador de herramientas
  - [x] Catálogo de servidores de la plataforma por tareas
  - [x] Tokens de gateway (se muestran una sola vez) y «Conectar Claude Code»
  - [x] Pruebas (unitarias, de navegador y de accesibilidad)
- [x] **FE-5 — Cuenta y administración**
  - [x] Deshacer una aprobación: «Volver a pendiente» en publicaciones aprobadas aún en cola (MCP-06 hecho en el servidor MCP v1.2.0)
  - [x] Mi cuenta y privacidad (2FA, sesiones, mis declaraciones, exportar y borrar datos)
  - [x] Administración visible solo para el titular y administradores delegados; pantalla del titular para dar, limitar en el tiempo y revocar el permiso
  - [x] Sección Usuarios (solo titular): lista alfabética, buscador, mostrar 10/20/50/200/todos, gestionar permisos, última conexión
  - [x] Invitaciones (invitar por correo, código de un solo uso (1–7 días), tipo de cuenta, reenviar / regenerar / revocar)
  - [x] Cola de moderación
  - [x] Formulario público de denuncias
- [x] **Ayuda y soporte** (extra tras FE-5)
  - [x] Sección de Ayuda con buscador (por palabra clave, temas según permisos) y página de contacto con soporte
  - [x] Campos secretos (tokens, claves de firma) con botón «Ver» que se vuelve a ocultar a los 3 segundos
  - [x] Contacto con preguntas frecuentes a la izquierda y formulario a la derecha (casilla de aceptación, aviso de reCAPTCHA v3), página pública de preguntas frecuentes y botones «Volver a JAHesclusa»
  - [x] Menú lateral colapsable (doble flecha: solo iconos y el contenido ocupa todo el ancho; no se abre al pasar el ratón)
  - [x] Pestañas de la bandeja Pendientes · En cola · Publicadas · Todas · Papelera; enviar a la papelera (con confirmación), restaurar, eliminar definitivamente y vaciar la papelera (MCP-07 ya está en el servidor, v1.3.0; falta conectar el panel al servidor real)
  - [x] Las herramientas de varios servidores pueden estar abiertas a la vez, cada una con su botón de cerrar
- [x] **FE-6 — Calidad, accesibilidad y comparación con la maqueta**
  - [x] Barrido de accesibilidad con axe (WCAG 2.x AA + buenas prácticas) en 21 pantallas × escritorio/móvil × claro/oscuro × ES/EN: 0 incidencias y 0 desbordes
  - [x] Teclado, trampa y retorno del foco, «saltar al contenido», movimiento reducido; maqueta y app comparadas pantalla a pantalla
- [x] **FE-7 — Preparación para el backend**
  - [x] Fuente de datos HTTP (`src/datos/http/`) que implementa todas las fuentes de la interfaz con el mismo contrato que la de ejemplo
  - [x] Esquemas Zod en la frontera: una respuesta que incumple el contrato nunca se pinta
  - [x] Manejo de 401 / 403 / 404 / 412 / 422 / 429 / 5xx y de fallos de red; renovación automática del CSRF; `If-Match` e `Idempotency-Key`
  - [x] Estados de carga y error con botón «Reintentar» en todas las pantallas; un 401 cierra la sesión local y una cuenta suspendida va a su pantalla
  - [x] Selección de la fuente al compilar (`NEXT_PUBLIC_FUENTE_DATOS`) y `npm run check:sin-mock`: la fuente de ejemplo no puede llegar a un paquete de producción
  - [x] Documento de entrega para el backend (doc 30): rutas por pantalla, tabla de errores, qué falta

### Proyecto (todas las fases, doc 07)

- [x] **Fase 0 — Planificación y maqueta** (falta la revisión final del titular)
- [ ] **Fase 1 — Aprobación en el MCP y API de administración** (código y pruebas hechos en el repositorio del MCP; falta el despliegue)
- [ ] **Fase 2 — Base del panel** (login real, base de datos, CI, imagen endurecida)
- [ ] **Fase 3 — Bandeja de aprobación con el servidor MCP real**
- [ ] **Fase 4 — Gestión de servidores MCP**
- [ ] **Fase 5 — Gateway MCP** (Claude Code pasa por el panel)
- [ ] **Fase 6 — Endurecimiento y operación** (copias, alertas, guardián de secretos)
- [ ] **Fase 7 — Cumplimiento legal y beta cerrada por invitación**

## Reglas del proyecto

- Código **comentado para un programador junior** (breve, por bloque: qué hace y por qué).
- **Coste cero**: dependencias mínimas y gratuitas.
- Los commits y envíos los hace el titular; Cloudflare lo gestiona solo el titular.

## Modo demo

En desarrollo (o compilando con `NEXT_PUBLIC_MODO_DEMO=1`) se muestran enlaces y códigos de prueba
(invitación `demo-token`, código `JAH-7K4Q-9M2X`). En el acceso vale cualquier correo con forma válida y
una contraseña; un correo que empiece por `usuario` entra sin permisos de administración. En producción
real está desactivado.

## Comandos (necesita Node 22)

| Comando                       | Para qué                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------ |
| `npm install`                 | Instala las dependencias                                                       |
| `npm run dev`                 | Arranca en modo desarrollo (http://localhost:3000)                             |
| `npm run build` / `npm start` | Compila y arranca la versión de producción                                     |
| `npm run typecheck`           | Comprueba los tipos (TypeScript estricto)                                      |
| `npm run lint`                | Revisa el código con ESLint                                                    |
| `npm test`                    | Pruebas unitarias y de componentes (Vitest)                                    |
| `npm run e2e`                 | Compila en modo demo y ejecuta las pruebas de navegador (Playwright, Chrome)   |
| `npm run build:http`          | Compilación de producción contra la API real (`NEXT_PUBLIC_FUENTE_DATOS=http`) |
| `npm run check:sin-mock`      | `build:http` + falla si la fuente de ejemplo está dentro del paquete           |
| `npm run check`               | Tipos + lint + pruebas                                                         |
| `npm run format`              | Da formato al código (Prettier)                                                |

## Estructura (`src/`)

- `app/` — pantallas (rutas de Next.js): `(publico)` acceso, registro, suspendida y legales; `(panel)` panel con sesión; `dev/` solo desarrollo.
- `componentes/ui/` — piezas reutilizables. `componentes/estructura/` — marco de la app. `componentes/pantallas/` y `componentes/panel/` — pantallas completas.
- `contenido/` — textos legales y registro de normas con enlaces oficiales. `configuracion/` — datos del titular y modo demo.
- `datos/` — fuente de datos: interfaz, versión de ejemplo (`mock/`), versión real por HTTP (`http/`: cliente, errores, esquemas Zod) y selección al compilar (`seleccion.ts`).
- `estilos/` — `tokens.css` (único sitio con colores y medidas), `componentes.css`, `app.css`.
- `i18n/` — textos en español e inglés y proveedor de idioma y tema.
- `servidor/` — lógica de negocio **sin importar nada de Next.js** (ADR-022); vacía hasta el backend.
- `lib/` — utilidades. `pruebas/` — pruebas unitarias. `e2e/` (raíz) — pruebas de navegador.
