# api — image de production (questions + votes en base).
# Contexte de build = la RACINE du repo :
#   docker build -f api/Dockerfile -t <image> .

# ---- étape 1 : les dépendances seules (express, pg, prom-client)
FROM node:20-alpine AS deps
WORKDIR /app/api
COPY api/package.json ./
RUN npm install --omit=dev

# ---- étape 2 : l'image finale
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/api/node_modules ./node_modules
COPY shared/ ./shared/
COPY api/package.json api/index.js ./api/
# /data : le pavillon (la route POST /pavillon écrit dedans, volume monté par compose)
RUN addgroup -S app && adduser -S app -G app \
    && mkdir -p /data && chown app:app /data
USER app
WORKDIR /app/api
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=3 --start-period=15s \
  CMD wget -qO- http://localhost:3000/sante || exit 1
CMD ["node", "index.js"]
