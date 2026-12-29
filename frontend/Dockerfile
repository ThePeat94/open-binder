FROM --platform=$BUILDPLATFORM node:24-slim AS interface
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend ./
ARG VERSION=local
# nginx runs as another user, who has to be able to read the files even if the clone is private.
RUN npx vite build && echo "{\"version\":\"$VERSION\"}" > dist/version.json && chmod -R go=rX dist

FROM nginxinc/nginx-unprivileged:stable-alpine
LABEL org.opencontainers.image.source=https://github.com/ThePeat94/open-binder
ARG VERSION=local
LABEL org.opencontainers.image.version=$VERSION
COPY --from=interface /src/dist /opt/deck-tracker/web
COPY --chmod=644 deploy/nginx-app.conf /etc/nginx/
COPY --chmod=644 deploy/nginx-docker.conf /etc/nginx/conf.d/default.conf
COPY LICENSE /
EXPOSE 8080
HEALTHCHECK --timeout=5s CMD ["wget", "-q", "--spider", "http://127.0.0.1:8080/"]
