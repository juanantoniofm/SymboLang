.DEFAULT_GOAL := help

.PHONY: help up down fondue proof ps logs build dist

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

up: ## Start the stack
	docker compose up -d

down: ## Stop the stack
	docker compose down

PY  = python:3.12-slim
NODE = node:22-alpine
DOCKER_RUN = docker run --rm --user $$(id -u):$$(id -g) -v "$(CURDIR)":/src -w /src

fondue: ## Construct the font (Docker, writes public/fonts/SymbolLang.ttf)
	$(DOCKER_RUN) -e HOME=/tmp -e PIP_ROOT_USER_ACTION=ignore $(PY) sh -c "pip install -q --target /tmp/pylib -r requirements.txt && PYTHONPATH=/tmp/pylib python foundry/build_symbolang.py -o public/fonts/SymbolLang.ttf --masters-dir foundry/masters"

proof: ## Font proof sheets and emblem gate (Docker -> archive/proof/)
	$(DOCKER_RUN) -e HOME=/tmp -e PIP_ROOT_USER_ACTION=ignore $(PY) sh -c "pip install -q --target /tmp/pylib -r requirements.txt && export PYTHONPATH=/tmp/pylib PYTHONDONTWRITEBYTECODE=1 && python foundry/proof_emblems.py && python foundry/proof_loved.py"

dist: ## Production build into dist/ (Docker, minified + content-hashed)
	$(DOCKER_RUN) -e HOME=/tmp $(NODE) sh -c "npm install --silent --no-save --prefix /tmp/b esbuild@0.25.5 && NODE_PATH=/tmp/b/node_modules node scripts/dist.mjs"

ps: ## Show the stack
	docker compose ps

logs: ## Show the last log lines of the stack
	docker compose logs --tail=40

build: ## Build the stack images
	docker compose build
