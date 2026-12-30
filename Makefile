.DEFAULT_GOAL := help
.PHONY: help install start phone api api-phone web web-phone db dev web-dev \
	check check-server check-web e2e measure format

DEV_DB := postgres://deck-tracker:deck-tracker@127.0.0.1:5460/deck-tracker?sslmode=disable
WEB := cd frontend &&
APP := cd backend && DATABASE_URL="$(DEV_DB)" DATA_DIR=../data go run ./cmd/deck-tracker

help: ## Show this overview
	@awk -F ':.*## ' '/^##@/ { printf "\n%s\n", substr($$0, 5) } /^[a-z0-9-]+:.*## / { printf "  make %-10s %s\n", $$1, $$2 }' Makefile

##@ On this computer

install: ## Install the packages
	$(WEB) npm ci

start: db ## Start the app: http://localhost:4600
	$(WEB) npx vite build
	@$(MAKE) -j2 api web

phone: db ## Start the app and open it for the phone on your Wi-Fi
	$(WEB) npx vite build
	@$(APP) phone
	@$(MAKE) -j3 api-phone web web-phone

api:
	$(APP) serve

api-phone:
	$(APP) serve --phone

web:
	$(WEB) npx vite preview

web-phone:
	$(WEB) npx vite preview --config vite.phone.config.ts

db:
	@docker compose -f compose.dev.yaml up -d --wait

##@ Development

dev: db ## Start with live reload: http://localhost:4601
	@$(MAKE) -j2 api web-dev

web-dev:
	$(WEB) npm run dev

check: check-server check-web ## Check style, types and unit tests

check-server: db
	cd backend && test -z "$$(gofmt -l .)" && go vet ./... && TEST_DATABASE_URL="$(DEV_DB)" go test -race ./...

check-web:
	$(WEB) npm run check

e2e: db ## Run the browser tests for desktop and phone
	$(WEB) E2E_DATABASE_URL="$(DEV_DB)" npm run e2e

measure: ## Measure the scanner with computer-made photos, takes a few minutes
	$(WEB) npm run scan:measure

format: ## Format the code
	cd backend && gofmt -w .
	$(WEB) npm run format
