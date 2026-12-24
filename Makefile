.DEFAULT_GOAL := help
.PHONY: help install start phone dev check e2e format setup deploy upload backup restore link

help: ## Zeigt diese Übersicht
	@awk -F ':.*## ' '/^##@/ { printf "\n%s\n", substr($$0, 5) } /^[a-z0-9-]+:.*## / { printf "  make %-9s %s\n", $$1, $$2 }' Makefile

##@ Auf diesem Rechner

install: ## Pakete installieren
	npm ci

start: ## App starten: http://localhost:4600
	npm start

phone: ## App starten und im WLAN für das Handy öffnen
	npm run phone

##@ Auf dem Server

deploy: ## Die aktuelle Version auf den Server bringen
	@npm run -s server update

backup: ## Die Sammlung vom Server nach data/backups/ sichern
	@npm run -s server backup

link: ## QR-Code und Link mit dem Schlüssel zeigen
	@npm run -s server link

upload: ## Die Sammlung von diesem Rechner auf den Server kopieren
	@npm run -s server upload

restore: ## Eine Sicherung einspielen: make restore file=data/backups/….db.gz
	@test -n "$(file)" || { echo "Welche Sicherung? make restore file=data/backups/….db.gz"; exit 1; }
	@npm run -s server upload "$(file)"

setup: ## Einmalig einrichten: make setup host=hetzner domain=karten.example.de
	@test -n "$(host)" -a -n "$(domain)" || { echo "So geht es: make setup host=hetzner domain=karten.example.de"; exit 1; }
	@npm run -s server setup "$(host)" "$(domain)"

##@ Entwickeln

dev: ## Mit Live-Reload starten: http://localhost:4601
	npm run dev

check: ## Stil, Typen und Unit-Tests prüfen
	npm run check

e2e: ## Browser-Tests für Desktop und Handy
	npm run e2e

format: ## Code formatieren
	npm run format
