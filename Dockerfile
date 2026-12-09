# Amberox on Google Cloud Run: one container serving the built React client and the
# Express API (same origin, like the Vercel deploy). Build: see cloudbuild.yaml.
FROM node:22-slim AS build
WORKDIR /app
COPY server/package*.json server/
COPY client/package*.json client/
RUN npm ci --prefix server && npm ci --prefix client
COPY server server
COPY client client
RUN npm run build --prefix server && npm run build --prefix client \
 && npm prune --omit=dev --prefix server

FROM node:22-slim
LABEL org.opencontainers.image.source="https://github.com/tharunkumardeveloper/amberox" \
      org.opencontainers.image.description="Amberox: three AI agents plan, check in code and fix your event schedule, budget and checklist." \
      org.opencontainers.image.licenses="MIT"
ENV NODE_ENV=production PORT=8080 STATIC_DIR=/app/client/dist
WORKDIR /app
COPY --from=build /app/server/package.json server/
COPY --from=build /app/server/node_modules server/node_modules
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/client/dist client/dist
USER node
EXPOSE 8080
CMD ["node", "server/dist/index.js"]
