# syntax=docker/dockerfile:1

# OASUS API image. Three stages as in the reference backend: `builder` compiles, `dev` keeps the toolchain for the
# compose dev loop, `production` is what the VM runs (compose project oasus-v2, no host port).
# Build from api/: docker build -f docker/Dockerfile --target production -t oasus-api:local .

# ---------------------------------------------------------------------------
# builder: compiles oasus-server, oasus-healthcheck and oasus-exportopenapi.
# The tag equals go.mod's `go 1.27.5` directive, so GOTOOLCHAIN=local never downloads another compiler.
# ---------------------------------------------------------------------------
FROM golang:1.27.5-trixie@sha256:0927a69e8e51ee2a7c8a9eebd81faf0dc9b363f3192a7e84f8c9b41635565f3c AS builder

# CGO_ENABLED=0 makes static binaries (required by distroless/static); GOFLAGS=-mod=readonly refuses to edit go.mod.
ENV CGO_ENABLED=0 \
    GOTOOLCHAIN=local \
    GOFLAGS=-mod=readonly

ARG GOPROXY=https://proxy.golang.org,direct
ENV GOPROXY=${GOPROXY}

WORKDIR /src

# Modules first, so editing a .go file does not re-resolve them.
COPY go.mod go.sum ./
RUN --mount=type=cache,id=oasus-gomod,target=/go/pkg/mod,sharing=locked \
    go mod download

COPY . .

# Explicit targets, not ./cmd/...: .dockerignore drops *_test.go and internal/testsupport/.
RUN --mount=type=cache,id=oasus-gomod,target=/go/pkg/mod,sharing=locked \
    --mount=type=cache,id=oasus-gocache,target=/root/.cache/go-build \
    go build -trimpath -buildvcs=false -ldflags="-s -w" -o /out/oasus-server ./cmd/server && \
    go build -trimpath -buildvcs=false -ldflags="-s -w" -o /out/oasus-healthcheck ./cmd/healthcheck && \
    go build -trimpath -buildvcs=false -ldflags="-s -w" -o /out/oasus-exportopenapi ./cmd/exportopenapi

# ---------------------------------------------------------------------------
# dev: unstripped binaries and the toolchain, for `docker compose` on a laptop. Never deployed.
# ---------------------------------------------------------------------------
FROM builder AS dev

RUN --mount=type=cache,id=oasus-gomod,target=/go/pkg/mod,sharing=locked \
    --mount=type=cache,id=oasus-gocache,target=/root/.cache/go-build \
    go build -trimpath -buildvcs=false -o /usr/local/bin/oasus-server ./cmd/server && \
    go build -trimpath -buildvcs=false -o /usr/local/bin/oasus-healthcheck ./cmd/healthcheck

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD ["/usr/local/bin/oasus-healthcheck", "-path=/health"]

CMD ["/usr/local/bin/oasus-server"]

# ---------------------------------------------------------------------------
# production: distroless static, nonroot. No shell, no package manager, no libc; ca-certificates are inherited and
# zoneinfo is embedded in the binary (time/tzdata). Digest pinned 2026-11-29 (PD-15); refresh with
# `docker buildx imagetools inspect gcr.io/distroless/static-debian13:nonroot`.
# ---------------------------------------------------------------------------
FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5 AS production

COPY --from=builder /out/oasus-server /out/oasus-healthcheck /usr/local/bin/

# Numeric uid/gid of the distroless nonroot user, so a runAsNonRoot check can verify it without /etc/passwd.
USER 65532:65532

# Documentation only: the bind port is OASUS_HTTP__PORT (default 8080). The VM compose publishes no host port.
EXPOSE 8080

# distroless has no curl: the probe is a static binary that dials 127.0.0.1 (never localhost) with a 2 s timeout.
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD ["/usr/local/bin/oasus-healthcheck", "-path=/health"]

# Build args, not secrets: both land in `docker history`. No OASUS_* credential may ever become a build arg.
ARG GIT_SHA=unknown
ARG BUILD_DATE=unknown

LABEL org.opencontainers.image.title="oasus-api" \
      org.opencontainers.image.description="OASUS dashboard API: oasus-server, oasus-healthcheck" \
      org.opencontainers.image.source="https://github.com/itsnurdin/new_oasus_dashboard" \
      org.opencontainers.image.revision="${GIT_SHA}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.base.name="gcr.io/distroless/static-debian13:nonroot"

# No ENTRYPOINT: with the default process in CMD, a compose `command:` replaces it uniformly.
CMD ["/usr/local/bin/oasus-server"]
