FROM caddy:2-alpine AS caddy

FROM --platform=$BUILDPLATFORM node:24-slim AS interface
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY frontend ./
ARG VERSION=local
# Caddy runs as another user, who has to be able to read the files even if the clone is private.
RUN npx vite build && echo "{\"version\":\"$VERSION\"}" > dist/version.json && chmod -R go=rX dist
# The file has the right to open port 80, so a container that gives up all rights cannot start it. A copy can. It keeps
# its date, so that an update of the app does not download it again.
COPY --from=caddy /usr/bin/caddy /tmp/caddy
RUN cp -p /tmp/caddy /caddy

FROM alpine:3
LABEL org.opencontainers.image.source=https://github.com/ThePeat94/open-binder
ARG VERSION=local
LABEL org.opencontainers.image.version=$VERSION
COPY --from=interface /caddy /
COPY --from=interface /src/dist /srv
COPY --chmod=644 frontend/Caddyfile /etc/caddy/
COPY LICENSE /
USER 1000:1000
# The only folder that can be written to.
ENV XDG_DATA_HOME=/tmp
EXPOSE 8080
HEALTHCHECK --timeout=5s CMD ["wget", "-q", "--spider", "http://127.0.0.1:8080/"]
CMD ["/caddy", "run", "--config", "/etc/caddy/Caddyfile"]
