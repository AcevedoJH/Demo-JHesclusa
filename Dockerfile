# ============================================================================
# JHesclusa PANEL image (Next.js + server). Three stages:
#   1) deps    → installs dependencies from the package-lock (reproducible).
#   2) build   → builds the panel WITH THE REAL API and checks that the sample data source has not
#                leaked into the browser bundle (it would accept any password: it must not reach
#                production). It also bundles the administration script (dist-scripts/sembrar.mjs).
#   3) run     → final image: only what is needed to run, without build tools,
#                as an UNPRIVILEGED user.
# Build:   docker compose build
# ============================================================================
ARG NODE_IMAGE=node:22-bookworm-slim

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# `--ignore-scripts`: no dependency runs install-time code.
RUN npm ci --ignore-scripts

FROM deps AS build
WORKDIR /app
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# PUBLIC address of the Forms Worker. `NEXT_PUBLIC_*` is fixed at BUILD time: it is not a secret, but to
# change it the image must be rebuilt (or pass `--build-arg NEXT_PUBLIC_FORMS_URL=…`).
ARG NEXT_PUBLIC_FORMS_URL=https://form-jhesclusa.acevedojavier.dev
ENV NEXT_PUBLIC_FORMS_URL=$NEXT_PUBLIC_FORMS_URL
# Builds with NEXT_PUBLIC_FUENTE_DATOS=http and fails if the bundle contains the sample source.
RUN npm run check:sin-mock
RUN npm run build:scripts
# Removes dev dependencies: the final image carries only the production ones.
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
# SQL migrations (applied automatically on startup) and the administration script.
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/dist-scripts ./dist-scripts
COPY --from=build /app/package.json /app/next.config.mjs ./
# The `node` user (uid 1000) already exists in the official image: nothing runs as root.
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3000"]
