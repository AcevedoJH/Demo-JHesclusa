# JHesclusa

[🇬🇧 English (por defecto)](README.md) · 🇪🇸 Español

Panel web para **conectar y supervisar servidores MCP** y para **revisar, editar y aprobar** lo que un
agente de IA (Claude Code) propone publicar. Nada se publica hasta que una persona lo aprueba. Repositorio
privado; el diseño, las reglas y la maqueta viven fuera de él, en `../planificacion-proyecto/` (empezar por
su `README.md`; plan del frontend en el documento 25).

> **Estado actual:** el **frontend está completo** y el **hito 1 del backend está cerrado** (acceso con 2FA, bandeja real contra el MCP, gateway para Claude Code, aprobación humana activa y comprobación de medios de Instagram). El hito 2 (servidores y gateway) es lo siguiente: ver la lista «Backend» más abajo y el doc 32.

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
  - [x] Contacto con preguntas frecuentes a la izquierda y formulario a la derecha (casilla de aceptación, aviso de reCAPTCHA v3), página pública de preguntas frecuentes y botones «Volver a JHesclusa»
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
- [x] **Portada viva** (17/12, doc 35): luz suave en movimiento y rejilla de puntos detrás de la página, esquema del flujo animado (la acción espera en JHesclusa hasta que se aprueba), ondas de luz entre secciones, servicios en órbita alrededor del avatar robot de JHesclusa, tarjetas de cristal que aparecen al bajar, una hoja de ruta cuya línea se enciende al desplazarse e imágenes de sección (la esclusa tras «Cómo funciona», el escudo tras «Principios»). Todo decorativo, sin recursos externos y totalmente quieto con «menos movimiento» (del sistema o del ajuste del panel). Pendiente: la tercera imagen, para la hoja de ruta
- [x] **Botón flotante de accesibilidad** en todas las páginas públicas (17/12, doc 35): abajo a la derecha, abre tamaño del texto, contraste alto, reducir animaciones y vista compacta; se aplica al momento, se guarda en el dispositivo y, con sesión, en la cuenta
- [x] **Efecto linterna en todas las tarjetas** del sitio público (17/12, doc 35): también en la órbita de servicios, la placa de «Principios», el panel de accesibilidad y las listas de documentación; una sola pieza, `linterna.ts`
- [x] **Menú móvil a su lado y lado de los controles** (17/12, doc 35): en móvil el menú es una caja junto al botón ☰ con las opciones alineadas a su lado; un interruptor (en el menú y en el panel de accesibilidad) pasa el menú, la marca y el botón de accesibilidad al lado izquierdo; se recuerda en el dispositivo (`jah-menu-lado`). «Principios» en móvil deja ver el escudo, con el texto sin caja y legible
- [x] **Efectos de scroll de la portada en móvil** (17/12, doc 35): «Qué incluye» pasa a ser una pila de tarjetas torcidas que se posan una sobre otra, y «Hoja de ruta» fija la sección y recorre las tarjetas una a una (los puntos aparecen de uno en uno, con pausa, y las tarjetas se alejan por la línea como una soga). Solo ≤800 px y sin «menos movimiento»; la matemática está en `lib/apilado.ts` y los hooks en `EfectosScroll.tsx`

### Backend (BE-n, doc 32; hitos del ADR-027)

> Última actualización: 2026-12-02. **Hito 1 cerrado: desplegado y verificado en el servidor del titular** (panel en `jhesclusa.acevedojavier.dev`, detrás de Cloudflare Access; 2FA activado; MCP de Instagram registrado). Lo que falta, en orden, está marcado abajo; el detalle de cada bloque está en el doc 32.

> **Permisos por área y nivel (2026-12-18, ADR-051):** los administradores delegados tienen seis permisos por área —Usuarios (ver / gestionar), Moderación (ver / gestionar) e Invitaciones (invitar / gestionar)— con caducidad a una fecha **y hora** exactas. Un delegado puede suspender y reactivar, pero **nunca bloquear ni borrar cuentas, cambiar roles, invitar administradores ni ver datos de evasión**; solo el titular. Migración 0039 (se aplica al desplegar).

> **Avances posteriores (2026-12-10, commits locales aún sin push; detalle en los docs 15, 20 y 32):** recuperación de contraseña por correo (30 min, un solo uso; cierra **todas** las sesiones por defecto, con casilla para mantenerlas) · cambio de correo con reversión de 7 días · **BE-18** suite de aislamiento por propietario sobre toda la tabla de rutas + tope de 256 KiB en cuerpos JSON · **BE-13** administradores delegados (`admin_grants` de solo añadir; permisos `moderation` e `invitations` por separado; se comprueban en cada petición con 2FA obligatorio; `PUT /admin/users/{id}/admin-role`; aviso 7 días antes de caducar) · **correo de acceso desde un dispositivo nuevo** (huella de cookie, sin guardar IP) · **`GET /me/export`** (descargar mis datos, sin secretos) · cabeceras de seguridad y CSP en `next.config.mjs`. Las migraciones 0027–0029 se aplican al desplegar. Pendiente de BE-13: validar el JWT de Cloudflare Access.

**Hito 1 — Panel real del titular**

- [x] **BE-1 — Base y cifrado** (PostgreSQL + Drizzle, cifrado de sobre AES-256-GCM, auditoría de solo añadir)
- [ ] **BE-2 — Acceso y cuenta** (parcial)
  - [x] Contraseña argon2id, registro cerrado, 2FA con códigos de recuperación, CSRF, límite de intentos, errores RFC 9457
  - [x] Cambio de correo · recuperación de contraseña · exportar mis datos (`GET /me/export`) · aviso de dispositivo nuevo _(2026-12-10)_
  - [ ] Passkeys reales · lista y cierre de **una** sesión
- [x] **BE-3 — Bandeja real contra el MCP** (14 rutas; una conexión SSE por servidor; 2FA exigido; auditoría sin contenido)
  - [x] Pestaña «Rechazadas» y botón «Volver a pendiente» (reabrir un rechazo; MCP v1.4.0, MCP-08)
- [x] **BE-4 — Despliegue del hito 1** _(hito 1 cerrado el 2026-12-02)_
  - [x] Guía ejecutada: imagen publicada por GitHub Actions en GHCR, panel y base de datos levantados, titular creado, 2FA activado, MCP registrado con el script, MCP unido a `mcp_internal` (MCP-02, parte 1), Cloudflare Access (Google) y túnel
  - [x] **`REQUIRE_APPROVAL=true` en el MCP** y agente (Claude Code) conectado por el gateway: lo que propone llega a la bandeja pendiente de aprobar
  - [x] Comando de emergencia `restablecer-clave` (contraseña del titular, con `--quitar-2fa` opcional) y aviso de caducidad del token de Instagram con comando `token-instagram` para anotar la fecha
  - [ ] **Primera publicación real** (miércoles 2/12/2026 09:30): comprobar `published` y que se ve en Instagram · retirar la publicación de puertos del MCP (MCP-02, parte 2)

**Hito 2 — Servidores y gateway** _(siguiente)_

- [ ] **BE-7 — Gateway MCP** (Claude Code pasa por el panel) — _en curso_
  - [x] 7.1 Modelo y alta: dirección y token del MCP (cifrado), comprobados al registrar
  - [x] 7.2 Tokens de gateway (crear con 2FA, valor una sola vez, alcance por servidor, revocar, máximo 20 activos)
  - [x] 7.3 La puerta `/mcp/<slug>` (valida el token, el alcance y anota el último uso)
  - [x] 7.4 Traductor Streamable HTTP ⇄ SSE (SDK oficial, sin sesión, una conexión compartida por servidor, reintentos seguros)
  - [x] 7.5 Permisos por herramienta (lista blanca por servidor), actividad del agente (solo metadatos, 90 días) y límite de 120 peticiones/minuto por token. _La interfaz de herramientas y de actividad llega con BE-5._
  - [x] 7.6 Token de servicio de Cloudflare Access solo para `/mcp/*` (verificado)
  - [x] 7.7 «Conectar Claude Code»: comando real en la interfaz; prueba de punta a punta con la suscripción hecha
- [ ] **BE-5 — Servidores MCP completo**: alta desde la interfaz, categoría, conectar / desconectar / eliminar, explorador real, salud periódica _(hoy el alta se hace con el script `sembrar`)_
- [ ] **BE-6 — Servidores externos y declaración de confianza** (doc 12). Hecho en código: cliente anti-SSRF, cadena de declaraciones firmadas, reconfirmación si cambian las herramientas, registro personal + exportación, controles del titular (desactivar servidor / bloquear host / cuentas suspendidas), tope por persona (60 pet./min) y scripts de aislamiento de la salida (`despliegue/aplicar-aislamiento.sh`, `verificar-aislamiento.sh`). **Pendiente (operación del titular, no es código): aplicar y verificar el aislamiento de red en el servidor (doc 08) antes de invitar a nadie**; queda el paso 6.10 (cierre + revisión de textos legales)
- [ ] **BE-8 — Categorías y secciones** · [ ] **BE-9 — Buzón de avisos** · [ ] **BE-10 — Catálogo de servidores de la plataforma**

**Hito 3 — Beta cerrada por invitación**

- [ ] BE-11 correo transaccional · BE-12 invitaciones y registro · BE-13 usuarios, roles y delegados · BE-14 ciclo de vida de cuentas · BE-15 acceso con proveedores · BE-16 moderación · BE-17 contacto y denuncias · BE-18 cuotas y aislamiento · BE-19 papelera automática · BE-20 cumplimiento técnico

**Hito 4 — Operación y endurecimiento**

- [ ] BE-21 guardián de secretos (Worker) · BE-22 copias en R2 · BE-23 observabilidad · BE-25 seguridad final · BE-26 rendimiento
- [ ] **BE-24 — CI/CD** (parcial)
  - [x] Workflow de GitHub Actions: tipos, lint y pruebas; construcción y publicación de la imagen en GHCR; conservar solo las 3 últimas versiones
  - [ ] `npm audit`, escaneo de secretos, Dependabot, pruebas contra PostgreSQL real, e2e en CI

### Proyecto (todas las fases, doc 07)

- [x] **Fase 0 — Planificación y maqueta** (falta la revisión final del titular)
- [x] **Fase 1 — Aprobación en el MCP y API de administración** (desplegada con GitLab CI/CD; `REQUIRE_APPROVAL=true` activo; MCP v1.6.0 con inspección de medios)
- [ ] **Fase 2 — Base del panel** (login real, base de datos, CI, imagen endurecida) — _en curso: ver «Backend»_
- [ ] **Fase 3 — Bandeja de aprobación con el servidor MCP real**
- [ ] **Fase 4 — Gestión de servidores MCP**
- [ ] **Fase 5 — Gateway MCP** (Claude Code pasa por el panel)
- [ ] **Fase 6 — Endurecimiento y operación** (copias, alertas, guardián de secretos)
- [ ] **Fase 7 — Cumplimiento legal y beta cerrada por invitación**

## Reglas del proyecto

- Código **comentado para un programador junior** (breve, por bloque: qué hace y por qué).
- **Coste cero**: dependencias mínimas y gratuitas.
- Los commits y envíos los hace el titular; Cloudflare lo gestiona solo el titular.

## Actualizar el panel en el servidor (hay que hacerlo a mano, cada vez)

**Regla:** cada vez que el workflow de GitHub Actions termine en verde con una versión nueva, **el servidor NO se actualiza solo**. Actualizarlo es una decisión tuya (ADR-037). Pasos, en el servidor, en la carpeta del panel (`~/jhesclusa`):

```bash
cd ~/jhesclusa
docker compose pull          # 1) descarga la imagen nueva de GHCR (no cambia nada todavía)
docker compose up -d         # 2) recrea el panel con la imagen nueva (aplica las migraciones de la base de datos al arrancar)
docker compose ps            # 3) comprueba que los dos servicios están «healthy»
curl -s http://127.0.0.1:3100/api/healthz     # 4) debe responder {"ok":true}
```

- **Cuándo:** tras ver en GitHub → _Actions_ que el trabajo «Construir y publicar la imagen» salió en verde. Si el workflow falló, **no hay imagen nueva** y el servidor sigue con la anterior.
- **Qué versión corre:** `docker inspect jhesclusa-panel --format '{{index .Config.Labels "org.opencontainers.image.revision"}}'` muestra el commit; compáralo con el de GitHub. (Si sale vacío: `docker compose images`.)
- **Volver atrás:** en `~/jhesclusa/.env` pon `PANEL_VERSION=sha-xxxxxxx` (una etiqueta anterior, visible en GitHub → _Packages_) y ejecuta `docker compose up -d`. **Ojo:** las migraciones de la base de datos solo avanzan; si la versión nueva cambió la base de datos, restaura antes la copia de seguridad.
- **El MCP de Instagram es distinto:** se despliega **solo** con GitLab CI/CD en cada `push` a `main` (ADR-035). El panel, no.
- **Por qué no es automático:** una actualización automática desplegaría en producción cualquier imagen que llegue a GHCR, y las migraciones no se pueden deshacer. Mantener este paso manual es una barrera de seguridad (si alguien tomara tu cuenta de GitHub, no llegaría solo a tu servidor). Detalle y alternativas: doc 08 de la carpeta de planificación.

## Emergencia: restablecer la contraseña del titular

Si pierdes la contraseña del panel, ejecuta esto **en el servidor** (solo funciona desde allí: hace falta acceso al contenedor del panel y ninguna ruta web lo activa). No contiene secretos, así que puede estar en un repositorio público:

```bash
cd ~/jhesclusa
docker compose run --rm -it panel node dist-scripts/sembrar.mjs restablecer-clave --correo tu@correo.ejemplo
```

- Pide la **nueva contraseña** (mínimo 12 caracteres) **dos veces**, sin mostrarla. **No** la escribas en la línea de comandos (quedaría en el historial de la terminal). Si prefieres un fichero: `--clave-file /ruta/fichero`, creado con `chmod 600` y borrado después (`shred -u`).
- Guarda el nuevo hash argon2id, **cierra todas las sesiones abiertas** del titular y lo anota en la auditoría (sin secretos). El **2FA se conserva**: entras con la nueva contraseña y tu código.
- ¿Perdiste también el móvil y los códigos de recuperación? Añade `--quitar-2fa`: desactiva el 2FA y el panel te exigirá activarlo de nuevo al entrar.
- Solo se puede restablecer así al **titular**. No toca Cloudflare Access (acceso con Google), ni los tokens del gateway ni los del MCP.
- Si el panel dice «demasiados intentos», espera unos minutos o `docker compose restart panel`.
- El comando vive en la imagen desplegada: está disponible tras `docker compose pull && docker compose up -d`.
- **Lo que de verdad puede dejarte fuera es perder el acceso al servidor o los secretos, no este comando.** Guarda el acceso SSH y el `.env` del panel (sobre todo `ENCRYPTION_KEY`) en tu gestor de contraseñas. Detalles: doc 08 de la carpeta de planificación.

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
