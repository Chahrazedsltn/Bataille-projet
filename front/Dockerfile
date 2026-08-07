# front — image de production.
# Contexte de build = la RACINE du repo (pour embarquer shared/) :
#   docker build -f front/Dockerfile -t <image> .

# ---- étape 1 : les dépendances seules (couche cachée tant que package.json ne change pas)
FROM node:20-alpine AS deps
WORKDIR /app/front
COPY front/package.json ./
RUN npm install --omit=dev

# ---- étape 2 : l'image finale
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/front/node_modules ./node_modules
COPY shared/ ./shared/
COPY front/package.json front/index.js ./front/
COPY front/views/ ./front/views/
COPY front/public/ ./front/public/
# utilisateur non privilégié + /data pour le pavillon (volume monté par compose)
RUN addgroup -S app && adduser -S app -G app \
    && mkdir -p /data && chown app:app /data
USER app
WORKDIR /app/front
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=3 --start-period=15s \
  CMD wget -qO- http://localhost:3000/sante || exit 1
CMD ["node", "index.js"]
