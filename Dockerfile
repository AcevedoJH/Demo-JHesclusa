# ============================================================================
# Imagen del PANEL de JHesclusa (Next.js + servidor). Tres etapas:
#   1) deps    → instala las dependencias a partir del package-lock (reproducible).
#   2) build   → compila el panel CON LA API REAL y comprueba que la fuente de datos de ejemplo no se ha
#                colado en el paquete del navegador (aceptaría cualquier contraseña: no debe llegar a
#                producción). También empaqueta el script de administración (dist-scripts/sembrar.mjs).
#   3) run     → imagen final: solo lo necesario para ejecutar, sin herramientas de compilación,
#                como usuario SIN privilegios.
# Construir:   docker compose build
# ============================================================================
ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# `--ignore-scripts`: ninguna dependencia ejecuta código de instalación (doc 06).
RUN npm ci --ignore-scripts

FROM deps AS build
WORKDIR /app
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Dirección PÚBLICA del Worker de formularios (doc 43). `NEXT_PUBLIC_*` se fija al COMPILAR: no es un secreto, pero para
# cambiarla hay que reconstruir la imagen (o pasar `--build-arg NEXT_PUBLIC_FORMS_URL=…`).
ARG NEXT_PUBLIC_FORMS_URL=https://form-jhesclusa.acevedojavier.dev
ENV NEXT_PUBLIC_FORMS_URL=$NEXT_PUBLIC_FORMS_URL
# Compila con NEXT_PUBLIC_FUENTE_DATOS=http y falla si el paquete contiene la fuente de ejemplo.
RUN npm run check:sin-mock
RUN npm run build:scripts
# Quita las dependencias de desarrollo: la imagen final solo lleva las de producción.
RUN npm prune --omit=dev --ignore-scripts

FROM ${NODE_IMAGE} AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
# Migraciones SQL (se aplican solas al arrancar) y script de administración.
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/dist-scripts ./dist-scripts
COPY --from=build /app/package.json /app/next.config.mjs ./
# El usuario `node` (uid 1000) ya existe en la imagen oficial: nada se ejecuta como root.
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000"]
