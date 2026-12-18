# Root Makefile: delegates to web/ (bun) and api/ (go). Every recipe is a plain command you can paste by hand
# (make is often missing on Windows). Tool pins live in ONE place each: bun in web/package.json packageManager,
# Go in the api/go.mod go directive, golangci-lint / govulncheck / redocly / scanners below. CI reads these same variables
# (.github/workflows/*.yml repeat the values with a comment pointing here; keep them equal).

.PHONY: help setup dev dev-web dev-api check check-web check-api fmt test test-web test-api test-api-docker \
	test-e2e build build-web build-api docker-build docker-lint docker-scan contract contract-lint contract-types \
	fixtures fixtures-capture fixtures-verify clean

GOLANGCI_LINT_VERSION := v2.15.0
GOVULNCHECK_VERSION   := v1.8.0
REDOCLY_VERSION       := 1.34.3
GO_IMAGE              := golang:1.27.5-trixie
HADOLINT_IMAGE        := ghcr.io/hadolint/hadolint:v2.15.1
TRIVY_IMAGE           := ghcr.io/aquasecurity/trivy:0.74.0
IMAGE_TAG             ?= local

## help: list targets
help:
	@grep -E '^## ' Makefile | sed 's/^## //'

## setup: install web dependencies (frozen lockfile) and download Go modules
setup:
	cd web && bun install --frozen-lockfile
	cd api && go mod download

## dev-web: Next dev server on :3000 (BFF upstream = FRONTEND_OASUS_API_URL in web/.env.local)
dev-web:
	cd web && bun run dev

## dev-api: Go API on :8080 (reads api/.env; see api/.env.example)
dev-api:
	cd api && go run ./cmd/server

dev: dev-web

## check: static checks for both tiers
check: check-web check-api

check-web:
	cd web && bun run check && bun run typecheck

check-api:
	cd api && test -z "$$(gofmt -l ./cmd/ ./internal/)" || { gofmt -l ./cmd/ ./internal/; echo "gofmt: files above need formatting"; exit 1; }
	cd api && go vet ./...
	cd api && go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@$(GOLANGCI_LINT_VERSION) run ./...

## fmt: format both tiers
fmt:
	cd web && bun run format
	cd api && gofmt -w ./cmd/ ./internal/

## test: unit tests for both tiers
test: test-web test-api

test-web:
	cd web && bun run test

test-api:
	cd api && go test -race -cover ./...

## test-api-docker: Go tests in a Linux container (Windows Smart App Control can block self-built test binaries)
test-api-docker:
	docker run --rm -v "$(CURDIR)/api:/src" -w /src -e GOFLAGS=-buildvcs=false $(GO_IMAGE) go test -race -cover ./...

## test-e2e: Playwright with the BFF stubbed from contracts/fixtures/v1
test-e2e:
	cd web && bun run test:e2e

## build: production builds of both tiers
build: build-web build-api

build-web:
	cd web && bun run build

build-api:
	cd api && CGO_ENABLED=0 go build -trimpath -o bin/oasus-server ./cmd/server

## docker-build: build both production images (tags oasus-web:$(IMAGE_TAG), oasus-api:$(IMAGE_TAG))
docker-build:
	docker build -f web/docker/Dockerfile -t oasus-web:$(IMAGE_TAG) web
	docker build -f api/docker/Dockerfile --target production -t oasus-api:$(IMAGE_TAG) api

## docker-lint: hadolint both Dockerfiles
docker-lint:
	docker run --rm -i $(HADOLINT_IMAGE) hadolint --failure-threshold warning - < web/docker/Dockerfile
	docker run --rm -i $(HADOLINT_IMAGE) hadolint --failure-threshold warning - < api/docker/Dockerfile

## docker-scan: Trivy HIGH/CRITICAL on both images, ignore list .trivyignore, no --ignore-unfixed
docker-scan:
	docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$(CURDIR)/.trivyignore:/.trivyignore:ro" $(TRIVY_IMAGE) image --severity HIGH,CRITICAL --exit-code 1 --scanners vuln,secret --ignorefile /.trivyignore oasus-web:$(IMAGE_TAG)
	docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$(CURDIR)/.trivyignore:/.trivyignore:ro" $(TRIVY_IMAGE) image --severity HIGH,CRITICAL --exit-code 1 --scanners vuln,secret --ignorefile /.trivyignore oasus-api:$(IMAGE_TAG)

## contract: lint the OpenAPI contract and regenerate web types (CI fails on a diff)
contract: contract-lint contract-types

contract-lint:
	npx --yes @redocly/cli@$(REDOCLY_VERSION) lint contracts/openapi.yaml --config contracts/redocly.yaml

contract-types:
	cd web && bun run gen:api-types
	git diff --exit-code -- web/src/types/generated

## fixtures: verify golden fixtures (capture needs OASUS_FIXTURE_BASE_URL and is read-only)
fixtures: fixtures-verify

fixtures-capture:
	node scripts/capture-fixtures.mjs

fixtures-verify:
	node scripts/verify-fixtures.mjs

## clean: remove local build output (never touches data or volumes)
clean:
	rm -rf web/.next web/coverage web/playwright-report web/test-results api/bin
