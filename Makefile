.DEFAULT_GOAL := help
.PHONY: help install start phone api api-phone web web-phone move db setup deploy deploy-api deploy-web backup restore link \
	dev web-dev check check-server check-web e2e measure format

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

move: db ## Take over the cards from before PostgreSQL: make move file=data/cards.db
	@test -n "$(file)" || { echo "Which file? make move file=data/cards.db"; exit 1; }
	@$(APP) move "$(abspath $(file))"

db:
	@docker compose -f compose.dev.yaml up -d --wait

##@ On the server

deploy: ## Save the collection, then bring the current version to the server
	@bash deploy/server.sh deploy

deploy-api: ## The same, but only the program
	@bash deploy/server.sh deploy-api

deploy-web: ## Bring only the interface to the server, without a restart
	@bash deploy/server.sh deploy-web

backup: ## Save the collection from the server to data/backups/
	@bash deploy/server.sh backup

restore: ## Bring back a backup: make restore file=data/backups/….dump
	@test -n "$(file)" || { echo "Which backup? make restore file=data/backups/….dump"; exit 1; }
	@bash deploy/server.sh restore "$(file)"

link: ## Show the QR code and the link with the key
	@bash deploy/server.sh link

setup: ## Set up once: make setup host=name@server domain=cards.example.com
	@test -n "$(host)" -a -n "$(domain)" || { echo "Usage: make setup host=name@server domain=cards.example.com"; exit 1; }
	@bash deploy/server.sh setup "$(host)" "$(domain)"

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
