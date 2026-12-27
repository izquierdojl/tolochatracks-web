# syntax=docker/dockerfile:1

# Línea LTS de Node: se usa el último parche disponible al construir.
FROM node:26-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY e2e/package.json e2e/package.json

# -- build: compila la API y la web ------------------------------------------
FROM base AS build
RUN npm ci
COPY tsconfig.base.json ./
COPY apps apps
RUN npm run build

# -- deps: solo las dependencias de ejecución de la API ----------------------
FROM base AS deps
RUN npm ci --omit=dev --workspace @tolochatracks/api

# -- runtime -----------------------------------------------------------------
FROM node:26-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    STATIC_DIR=/app/apps/web/dist
WORKDIR /app
# Los parches de Alpine suelen llegar antes que la imagen de Node. La aplicación
# no necesita gestores de paquetes en ejecución.
RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm \
            /usr/local/lib/node_modules/corepack \
            /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
            /opt/yarn*
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=70s --start-interval=2s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/api/dist/index.js"]
