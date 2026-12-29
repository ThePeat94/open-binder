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
LABEL org.opencontainers.image.source=https://github.com/ThePeat94/open-binder
ARG VERSION=local
LABEL org.opencontainers.image.version=$VERSION
COPY --from=program /deck-tracker /
COPY LICENSE /
# The user 1000 already owned the data in earlier versions of this image.
COPY --from=program --chown=1000:1000 /volumes/ /
VOLUME /data
USER 1000:1000
ENV DATA_DIR=/data LISTEN_ADDRESS=0.0.0.0
EXPOSE 4602
HEALTHCHECK --start-period=60s --timeout=5s CMD ["/deck-tracker", "healthcheck"]
ENTRYPOINT ["/deck-tracker"]
CMD ["serve", "--hosted"]
