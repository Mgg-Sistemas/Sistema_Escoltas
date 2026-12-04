FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
COPY packages/releases/ packages/releases/
RUN npm ci --ignore-scripts
COPY frontend/ frontend/
ARG SOURCE_COMMIT
ARG SUPABASE_URL
ARG SUPABASE_ANON_KEY
RUN huella="$(find frontend -name node_modules -prune -o -type f -print0 \
      | sort -z | xargs -0 sha256sum | sha256sum | cut -c1-12)" \
    && VITE_APP_VERSION="${SOURCE_COMMIT:-$huella}" npm run build --workspace frontend

FROM node:22-alpine
RUN apk add --no-cache postgresql17-client && pg_dump --version
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY backend/package.json backend/package-lock.json backend/
COPY packages/releases/ packages/releases/
RUN npm ci --prefix backend --omit=dev --ignore-scripts
COPY backend/ backend/
COPY --from=build /app/frontend/dist/ frontend/dist/
EXPOSE 8080
USER node
CMD ["node", "backend/src/server.js"]
