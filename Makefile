.DEFAULT_GOAL := help
.PHONY: help install start phone dev check e2e format setup deploy upload backup restore link

help: ## Show this overview
	@awk -F ':.*## ' '/^##@/ { printf "\n%s\n", substr($$0, 5) } /^[a-z0-9-]+:.*## / { printf "  make %-9s %s\n", $$1, $$2 }' Makefile

##@ On this computer

install: ## Install the packages
	npm ci

start: ## Start the app: http://localhost:4600
	npm start

phone: ## Start the app and open it for the phone on your Wi-Fi
	npm run phone

##@ On the server

deploy: backup ## Save the collection, then bring the current version to the server
	@npm run -s server update

backup: ## Save the collection from the server to data/backups/
	@npm run -s server backup

link: ## Show the QR code and the link with the key
	@npm run -s server link

upload: ## Copy the collection from this computer to the server
	@npm run -s server upload

restore: ## Bring back a backup: make restore file=data/backups/….db.gz
	@test -n "$(file)" || { echo "Which backup? make restore file=data/backups/….db.gz"; exit 1; }
	@npm run -s server upload "$(file)"

setup: ## Set up once: make setup host=name@server domain=cards.example.com
	@test -n "$(host)" -a -n "$(domain)" || { echo "Usage: make setup host=name@server domain=cards.example.com"; exit 1; }
	@npm run -s server setup "$(host)" "$(domain)"

##@ Development

dev: ## Start with live reload: http://localhost:4601
	npm run dev

check: ## Check style, types and unit tests
	npm run check

e2e: ## Run the browser tests for desktop and phone
	npm run e2e

format: ## Format the code
	npm run format
