# CarePlus Family Clinic V2 — one image: React web app + Express API + MCP server (HTTP at /mcp)
# ---- 1. install all dependencies ----
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---- 2. type-check + build the frontend ----
FROM deps AS build
COPY . .
RUN npm run build && npm test

# ---- 3. slim runtime ----
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 DB_PATH=/data/careplus.db
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src/data ./src/data
COPY src/shared ./src/shared
COPY src/types ./src/types
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node", "--import", "tsx", "server/index.ts"]
