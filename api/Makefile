.PHONY: help fmt fmt-check lint vet test test-race cover build run openapi tidy vuln verify docker-build docker-lint \
	docker-smoke test-docker verify-docker lint-docker print-golangci-version

# make is often missing on Windows: every recipe is written so it can be pasted by hand (replace $(VAR) with the value
# shown here and $$ with $).

BINARY := bin/oasus-server

# The ONE pin of golangci-lint. CI reads it with `make -s print-golangci-version`, so the local gate and CI can never
# drift apart (the reference repo pinned v2.13.2 here and v2.15.0 in CI).
GOLANGCI_LINT_VERSION := v2.15.0
GOVULNCHECK_VERSION   := v1.8.0
HADOLINT_IMAGE        := ghcr.io/hadolint/hadolint:v2.15.1

# Go in a Linux container: local Windows Go may be older than go.mod (go 1.27) and Smart App Control can block
# self-built test binaries. The named volumes cache modules and build output across runs.
GO_IMAGE   := golang:1.27.4-trixie
GO_DOCKER  := docker run --rm -v "$(CURDIR):/src" -w /src -v oasus-gomod:/go/pkg/mod -v oasus-gocache:/root/.cache/go-build $(GO_IMAGE)

IMAGE     := oasus-api
IMAGE_TAG ?= local

## help: list the targets
help:
	@grep -E '^## ' Makefile | sed 's/## //'

## print-golangci-version: print the pinned golangci-lint version (CI reads it)
print-golangci-version:
	@echo $(GOLANGCI_LINT_VERSION)

## fmt: format with the golangci-lint v2 formatters (gofmt + gofumpt)
fmt:
	golangci-lint fmt ./...

## fmt-check: fail when gofmt would change a file (first CI gate)
fmt-check:
	@test -z "$$(gofmt -l .)" || (gofmt -l . && echo 'gofmt: files above need formatting' && exit 1)

## lint: golangci-lint, integration files included
lint:
	golangci-lint run --build-tags=integration ./...

## lint-docker: golangci-lint in its pinned container
lint-docker:
	docker run --rm -v "$(CURDIR):/app" -w /app -v oasus-gomod:/go/pkg/mod -v oasus-gocache:/root/.cache/go-build \
		golangci/golangci-lint:$(GOLANGCI_LINT_VERSION) golangci-lint run --build-tags=integration ./...

## vet: go vet, integration files included
vet:
	go vet ./... && go vet -tags=integration ./...

## test: unit tests with coverage
test:
	go test -cover ./...

## test-race: unit tests under the race detector (needs CGO)
test-race:
	CGO_ENABLED=1 go test -race -covermode=atomic -cover ./...

## cover: coverage profile and per-function summary
cover:
	go test -covermode=atomic -coverprofile=coverage.out ./... && go tool cover -func=coverage.out | tail -1

## test-integration: parity against contracts/fixtures/v1 on a throwaway database (name must contain "test")
test-integration:
	go test -tags=integration -count=1 -run Parity ./internal/wiring/

## test-docker: the unit tests in the Go container (Windows)
test-docker:
	$(GO_DOCKER) go test -cover ./...

## verify-docker: the local gate in the Go container: tidy check, gofmt, vet, race tests
verify-docker:
	$(GO_DOCKER) sh -c 'go mod tidy -diff && test -z "$$(gofmt -l .)" && go vet ./... && go vet -tags=integration ./... && CGO_ENABLED=1 go test -race -cover ./...'

## verify: the CI check order: gofmt, mod verify, build, vet, lint, race tests, govulncheck
verify: fmt-check
	go mod verify
	go build ./...
	$(MAKE) vet lint test-race vuln

## vuln: govulncheck at its pinned version
vuln:
	go run golang.org/x/vuln/cmd/govulncheck@$(GOVULNCHECK_VERSION) ./...

## tidy: sync go.mod and go.sum
tidy:
	go mod tidy

## build: compile the server binary into ./bin
build:
	go build -o $(BINARY) ./cmd/server

## run: run the server from source (reads .env when present)
run:
	go run ./cmd/server

## openapi: write the code-first document to build/openapi.json (CI compares it with ../contracts/openapi.yaml)
openapi:
	go run ./cmd/exportopenapi -out build/openapi.json

## docker-build: build the production image with commit and date labels
docker-build:
	docker build -f docker/Dockerfile --target production \
		--build-arg GIT_SHA=$$(git rev-parse --short HEAD) \
		--build-arg BUILD_DATE=$$(date -u +%Y-%m-%dT%H:%M:%SZ) \
		-t $(IMAGE):$(IMAGE_TAG) .

## docker-lint: hadolint over docker/Dockerfile (fail on warning)
docker-lint:
	docker run --rm -i $(HADOLINT_IMAGE) hadolint --failure-threshold warning - < docker/Dockerfile

## docker-smoke: run the dev compose stack, probe /health and /ready, prove graceful shutdown
docker-smoke:
	docker compose up -d --build --wait api
	curl -fsS http://127.0.0.1:8090/health
	curl -fsS http://127.0.0.1:8090/ready
	docker compose stop -t 20 api
	docker compose logs api 2>&1 | grep "shutdown signal received"
