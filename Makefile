.DEFAULT_GOAL := help

.PHONY: help up down fondue proof emblems trace ps logs build

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

up: ## Start the stack
	docker compose up -d

down: ## Stop the stack
	docker compose down

fondue: ## Construct the font
	python foundry/build_symbolang.py -o public/fonts/SymbolLang.ttf --masters-dir foundry/masters

proof: ## Render the emblem proof sheet (archive/proof/emblems.html)
	python foundry/proof_emblems.py

emblems: ## Split archive emblem sheets into 27 PNGs (archive/emblems)
	uv run --with pillow --with numpy python foundry/split_emblems.py

trace: ## Trace archive/emblems/*.png to SVG (archive/emblems/svg)
	uv run --with pillow --with numpy --with potracer python foundry/trace_emblems.py

ps: ## Show the stack
	docker compose ps

logs: ## Show the last log lines of the stack
	docker compose logs --tail=40

build: ## Build the stack images
	docker compose build
