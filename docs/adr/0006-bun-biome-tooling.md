# ADR 0006: bun + Biome + Vitest + Playwright for web; pinned Go tooling for api

- Status: Accepted (decision D4 default)
- Date: 2026-11-26

## Context

The reference frontend uses bun (package manager and build runner), Biome (lint + format), Vitest + happy-dom,
Playwright + axe, and a Node alpine runner image. The reference backend pins golangci-lint, govulncheck, hadolint and
Trivy. The reference drifts in two places: bun (`package.json` 1.4.2 vs Dockerfile 1.3.14) and golangci-lint
(Makefile v2.13.2 vs CI v2.15.0).

## Decision

- web: bun is the package manager; its version lives only in `web/package.json` `packageManager`. CI reads it from
  there (`oven-sh/setup-bun` `bun-version-file`); the Dockerfile base must match it (checked in review).
- Biome replaces ESLint + Prettier (tabs, width 4, line width 100, single quotes, trailing commas).
- Vitest for unit and contract tests under `web/tests/`; Playwright with the BFF stubbed from `contracts/fixtures/v1`.
- The production image runs Node 24 alpine as uid 1001 from `.next/standalone`.
- api: Go version in `api/go.mod` `toolchain`; golangci-lint v2.15.0 and govulncheck v1.8.0 pinned in the root Makefile
  and repeated once in CI with a pointer comment; hadolint v2.15.1 and Trivy 0.74.0 likewise.
- CI is GitHub Actions (the reference CI is GitLab; this is a port of its stage order, not a copy).

## Consequences

- One pin per tool; review rejects a second, different value.
- Windows developers run Go tests in the `golang` container when Smart App Control blocks test binaries.
- The TypeScript major (D5) follows what `web/package.json` pins; the OpenAPI type generator keeps the reference
  side-toolchain if TypeScript 7 breaks it.
