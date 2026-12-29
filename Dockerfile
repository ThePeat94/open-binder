FROM --platform=$BUILDPLATFORM node:24-slim AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json vite.config.ts ./
COPY shared shared
COPY web web
# The app runs as another user, who has to be able to read the files even if the clone is private.
RUN npx vite build && chmod -R go=rX dist

FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS program
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend ./
ARG TARGETOS TARGETARCH VERSION=local
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH \
  go build -trimpath -ldflags="-s -w -X main.version=$VERSION" -o /deck-tracker ./cmd/deck-tracker
RUN install -d -m 700 /volumes/data

FROM gcr.io/distroless/static-debian12
COPY --from=program /deck-tracker /
COPY --from=web /src/dist /dist
COPY LICENSE /
# The user 1000 already owned the data in earlier versions of this image.
COPY --from=program --chown=1000:1000 /volumes/ /
VOLUME /data
USER 1000:1000
ENV DATA_DIR=/data WEB_ROOT=/dist LISTEN_ADDRESS=0.0.0.0 PORT=4600
EXPOSE 4600
HEALTHCHECK --start-period=60s --timeout=5s CMD ["/deck-tracker", "healthcheck"]
ENTRYPOINT ["/deck-tracker"]
CMD ["serve", "--hosted"]
