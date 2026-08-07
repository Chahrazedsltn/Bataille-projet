# annexe — image de production (le classement agrégé).
# Contexte de build = la RACINE du repo :
#   docker build -f annexe/Dockerfile -t <image> .

# ---- étape 1 : les dépendances seules
FROM node:20-alpine AS deps
WORKDIR /app/annexe
COPY annexe/package.json ./
RUN npm install --omit=dev

# ---- étape 2 : l'image finale
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/annexe/node_modules ./node_modules
COPY shared/ ./shared/
COPY annexe/package.json annexe/index.js ./annexe/
RUN addgroup -S app && adduser -S app -G app \
    && mkdir -p /data && chown app:app /data
USER app
WORKDIR /app/annexe
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=3 --start-period=15s \
  CMD wget -qO- http://localhost:3000/sante || exit 1
CMD ["node", "index.js"]
