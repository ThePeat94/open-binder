FROM node:24-slim AS packages
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM packages AS build
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
# The app runs as another user, who has to be able to read the files even if the clone is private.
RUN npx vite build && chmod -R go=rX dist server shared package.json LICENSE

FROM node:24-slim
WORKDIR /app
COPY --from=packages /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY --from=build /app/server server
COPY --from=build /app/shared shared
COPY --from=build /app/package.json /app/LICENSE ./
RUN install -d -m 700 -o node -g node /data
VOLUME /data
USER node
ENV NODE_ENV=production DB_PATH=/data/cards.db LISTEN_ADDRESS=0.0.0.0
EXPOSE 4600
HEALTHCHECK --start-period=60s --timeout=5s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4600/manifest.webmanifest').then(({ ok }) => process.exit(ok ? 0 : 1))"]
CMD ["node", "server/main.ts", "--hosted"]
