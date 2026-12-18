# syntax=docker/dockerfile:1

# Multi-stage build adapted from the reference frontend: bun installs and builds, a minimal
# node:24 alpine image runs the Next.js standalone server as a numeric non-root user.
# Build context = web/.  Example: docker build -f docker/Dockerfile -t oasus-web:dev .

# Optional prefix for a private/mirror registry. Empty = Docker Hub.
ARG BASE_REGISTRY=

# bun is pinned to the same version as package.json "packageManager" (1.3.14).
FROM ${BASE_REGISTRY}oven/bun:1.3.14 AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
  bun install --frozen-lockfile

FROM base AS builder
# No NEXT_PUBLIC_* value is set here on purpose: anything NEXT_PUBLIC_ is inlined into the bundle
# at build time. FRONTEND_* variables are server-only and read by `node server.js` at runtime.
# config/env.ts skips validation during `next build` (NEXT_PHASE=phase-production-build), so no
# placeholder secret is needed in this stage.
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun --bun next build

# Node 24 LTS on Alpine. Pin by digest when promoting to production (re-measure, never float).
FROM ${BASE_REGISTRY}node:24.22.1-alpine3.24 AS runner
WORKDIR /app

ENV NODE_ENV=production PORT=3000 HOSTNAME="0.0.0.0" NEXT_TELEMETRY_DISABLED=1

# Pull the Alpine security fixes published after the node base image was built (busybox, openssl, apk-tools, zlib). The
# Trivy gate (HIGH/CRITICAL) failed on exactly these packages with the base image alone; this keeps the gate honest
# without a .trivyignore entry. It floats within alpine 3.24 by design: a rebuild always takes the current fixes.
RUN apk upgrade --no-cache

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

# Standalone output only needs the Node runtime: npm/npx/corepack are attack surface here.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Numeric uid:gid so a runAsNonRoot check can verify it without an /etc/passwd lookup.
USER 1001:1001
EXPOSE 3000

# Node's global fetch instead of curl (curl is not in the alpine base). IPv4 explicit.
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["node", "server.js"]
