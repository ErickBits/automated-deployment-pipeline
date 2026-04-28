.PHONY: help install dev test test-unit test-integration lint build up down monitoring logs clean tf-init tf-plan tf-apply tf-destroy smoke

help: ## Show this help message
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2}'

# ── Application ───────────────────────────────────────────────────────────────

install: ## Install Node dependencies
	cd app && npm ci

dev: ## Start development server with hot reload
	docker compose up --build

test: ## Run all tests
	cd app && npm test

test-unit: ## Run unit tests with coverage
	cd app && npm run test:unit

test-integration: ## Run integration tests
	cd app && npm run test:integration

lint: ## Run ESLint
	cd app && npm run lint

lint-fix: ## Fix ESLint errors
	cd app && npm run lint:fix

# ── Docker ─────────────────────────────────────────────────────────────────────

build: ## Build Docker image
	docker build -t url-shortener:latest ./app

up: ## Start all services (app + MongoDB)
	docker compose up -d

down: ## Stop all services
	docker compose down

monitoring: ## Start monitoring stack (Prometheus + Grafana)
	docker compose -f docker-compose.monitoring.yml up -d
	@echo "Prometheus: http://localhost:9090"
	@echo "Grafana:    http://localhost:3001 (admin/admin)"

monitoring-down: ## Stop monitoring stack
	docker compose -f docker-compose.monitoring.yml down

logs: ## Tail application logs
	docker compose logs -f app

# ── Terraform ─────────────────────────────────────────────────────────────────

tf-init: ## Initialize Terraform
	cd terraform && terraform init

tf-plan: ## Preview infrastructure changes
	cd terraform && terraform plan

tf-apply: ## Apply infrastructure changes
	cd terraform && terraform apply

tf-destroy: ## Destroy all infrastructure
	@read -p "Destroy ALL infrastructure? [y/N] " confirm && [ "$$confirm" = "y" ] || exit 1
	cd terraform && terraform destroy

# ── Smoke Tests ───────────────────────────────────────────────────────────────

smoke: ## Run smoke tests against local server
	bash scripts/smoke-test.sh http://localhost:3000

smoke-prod: ## Run smoke tests against production (requires BASE_URL env var)
	bash scripts/smoke-test.sh $(BASE_URL)

# ── Utilities ─────────────────────────────────────────────────────────────────

clean: ## Remove build artifacts and Docker volumes
	docker compose down -v
	docker compose -f docker-compose.monitoring.yml down -v
	rm -rf app/coverage app/node_modules
