# Automated Deployment Pipeline

A production-grade CI/CD pipeline demonstrating automated testing, Docker containerization, AWS ECS Fargate deployment, and real-time monitoring with Prometheus and Grafana.

The demo application is a **URL Shortener API** — simple enough to stay out of the way, complete enough to exercise every stage of the pipeline.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                          GitHub Actions Pipeline                     │
│                                                                      │
│  push/PR  →  Lint  →  Unit Tests  →  Integration Tests              │
│                  ↓                                                   │
│           Security Audit  →  Build Image  →  Trivy Scan             │
│                                    ↓  (main branch only)            │
│                              Push to ECR  →  Deploy ECS             │
│                                    ↓                                │
│                            Smoke Tests  →  Notify Slack             │
└─────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────┐
│                           AWS Infrastructure (Terraform)             │
│                                                                      │
│   Internet  →  ALB  →  ECS Fargate (2–6 tasks, auto-scaling)        │
│                              ↓                                       │
│                        MongoDB Atlas                                 │
│                                                                      │
│   CloudWatch Logs  ·  CloudWatch Alarms  ·  ECR (image registry)    │
└──────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────┐
│                         Monitoring Stack (local / self-hosted)       │
│                                                                      │
│   App (/metrics)  →  Prometheus  →  Grafana Dashboards              │
│   Host Metrics    →  Node Exporter                                   │
└──────────────────────────────────────────────────────────────────────┘
```

## Tech Stack

| Layer | Technology |
|---|---|
| Application | Node.js 20, Express 4 |
| Database | MongoDB (Atlas in prod, in-memory for tests) |
| Containerization | Docker (multi-stage build) |
| Registry | Amazon ECR |
| Orchestration | Amazon ECS Fargate |
| Load Balancer | AWS Application Load Balancer |
| Infrastructure as Code | Terraform |
| CI/CD | GitHub Actions (9-stage pipeline) |
| Security Scanning | Trivy (container), npm audit (dependencies) |
| Monitoring | Prometheus + Grafana |
| Notifications | Slack Webhooks |

## Pipeline Stages

```
1. Lint               ESLint code quality check
2. Unit Tests         Jest + coverage threshold enforcement
3. Integration Tests  Full HTTP tests with mongodb-memory-server
4. Security Audit     npm audit --audit-level=high
5. Build & Scan       Docker multi-stage build + Trivy vulnerability scan
6. Push to ECR        Push versioned + latest tags (main branch only)
7. Deploy to ECS      Rolling deploy with circuit breaker + auto-rollback
8. Smoke Tests        10 automated HTTP checks against live environment
9. Notify             Slack notification (success or failure)
```

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/urls` | Create a short URL |
| `GET` | `/api/urls` | List all URLs (paginated) |
| `GET` | `/api/urls/:code/stats` | Get click stats for a URL |
| `DELETE` | `/api/urls/:code` | Delete a short URL |
| `GET` | `/:code` | Redirect to original URL |
| `GET` | `/health` | Health check (DB status, uptime) |
| `GET` | `/health/live` | Liveness probe |
| `GET` | `/health/ready` | Readiness probe |
| `GET` | `/metrics` | Prometheus metrics |

### Create Short URL

```bash
curl -X POST http://localhost:3000/api/urls \
  -H "Content-Type: application/json" \
  -d '{"originalUrl": "https://github.com"}'
```

```json
{
  "shortUrl": "http://localhost:3000/aB3xY9kZ",
  "shortCode": "aB3xY9kZ",
  "originalUrl": "https://github.com",
  "clicks": 0,
  "createdAt": "2026-04-28T10:00:00.000Z"
}
```

### Create with Custom Code

```bash
curl -X POST http://localhost:3000/api/urls \
  -H "Content-Type: application/json" \
  -d '{"originalUrl": "https://github.com", "customCode": "gh"}'
```

## Running Locally

### Prerequisites

- Docker & Docker Compose
- Node.js 20+ (for running tests without Docker)
- `make` (optional but recommended)

### Quick Start

```bash
git clone https://github.com/your-username/automated-deployment-pipeline
cd automated-deployment-pipeline

# Start the app + MongoDB
make up

# Verify it's running
curl http://localhost:3000/health
```

### Development with hot reload

```bash
cp app/.env.example app/.env
make install
make dev
```

### Running Tests

```bash
# All tests
make test

# Unit tests with coverage report
make test-unit

# Integration tests (spins up in-memory MongoDB)
make test-integration

# Linting
make lint
```

### Monitoring Stack

```bash
# Start app first
make up

# Start Prometheus + Grafana + Node Exporter
make monitoring
```

Open **Grafana** at [http://localhost:3001](http://localhost:3001) (admin / admin). The "URL Shortener - Application Metrics" dashboard is pre-provisioned.

Open **Prometheus** at [http://localhost:9090](http://localhost:9090).

## AWS Deployment

### 1. Configure GitHub Secrets

Go to your repository → Settings → Secrets and variables → Actions, and add:

| Secret | Description |
|---|---|
| `AWS_ACCESS_KEY_ID` | IAM user access key |
| `AWS_SECRET_ACCESS_KEY` | IAM user secret key |
| `SLACK_WEBHOOK_URL` | Slack incoming webhook URL |

### 2. Provision AWS Infrastructure with Terraform

```bash
cp .env.example .env
# Edit .env with your values

make tf-init

# Preview changes
make tf-plan

# Apply (creates VPC, ECS cluster, ALB, ECR, CloudWatch alarms)
make tf-apply
```

### 3. Trigger the Pipeline

Push to the `main` branch. The pipeline runs automatically:

```bash
git add .
git commit -m "feat: initial deployment"
git push origin main
```

Watch the pipeline in the **Actions** tab on GitHub.

### 4. Smoke Tests Against Production

```bash
BASE_URL=http://your-alb-dns-name.us-east-1.elb.amazonaws.com make smoke-prod
```

## Infrastructure Details

### ECS Fargate

- **Auto-scaling**: 2–6 tasks based on CPU utilization (target: 70%)
- **Deployment**: Rolling update with circuit breaker — auto-rolls back on failure
- **Capacity**: Mix of Fargate (70%) and Fargate Spot (30%) for cost savings

### CloudWatch Alarms

| Alarm | Threshold | Action |
|---|---|---|
| CPU High | > 80% for 2 min | Scale out |
| ALB 5xx | > 10 errors/min | Alert |

### ECR Lifecycle Policy

Images are automatically cleaned up — only the last 10 images are retained.

## Project Structure

```
automated-deployment-pipeline/
├── app/
│   ├── src/
│   │   ├── config/         # Database connection
│   │   ├── controllers/    # Route handlers
│   │   ├── middleware/     # Error handler, Prometheus metrics
│   │   ├── models/         # Mongoose schemas
│   │   └── routes/         # Express routers
│   ├── tests/
│   │   ├── unit/           # Controller unit tests (mocked DB)
│   │   └── integration/    # Full HTTP tests (mongodb-memory-server)
│   ├── Dockerfile          # Multi-stage: deps → builder → runner
│   └── package.json
├── monitoring/
│   ├── prometheus.yml      # Scrape config
│   └── grafana/
│       ├── datasources/    # Auto-provisioned Prometheus datasource
│       └── dashboards/     # Pre-built application dashboard
├── terraform/
│   ├── main.tf             # Provider + backend config
│   ├── vpc.tf              # VPC, subnets, NAT gateway
│   ├── ecr.tf              # Container registry
│   ├── ecs.tf              # ECS cluster, service, ALB, auto-scaling, alarms
│   ├── variables.tf
│   └── outputs.tf
├── scripts/
│   ├── smoke-test.sh       # 10-point health check script
│   └── deploy.sh           # Manual ECS deploy helper
├── .github/workflows/
│   └── pipeline.yml        # 9-stage CI/CD pipeline
├── docker-compose.yml           # App + MongoDB
├── docker-compose.monitoring.yml # Prometheus + Grafana + Node Exporter
└── Makefile                # Developer shortcuts
```

## Key Decisions

**Why ECS Fargate instead of EC2?**  
No server management, pay-per-task pricing, and native integration with ALB health checks and CloudWatch. Fargate Spot reduces cost by ~30% for non-critical tasks.

**Why mongodb-memory-server for integration tests?**  
Integration tests run in CI without any external services. Tests are fast, isolated, and reproducible across environments.

**Why multi-stage Docker build?**  
The final image contains only production dependencies and compiled code — no dev tools, test frameworks, or source map files. Reduces image size and attack surface.

**Why Trivy in the pipeline?**  
Scans both OS packages and application dependencies. Results are uploaded as SARIF to GitHub Security tab, making vulnerabilities visible without blocking the pipeline on warnings.

## License

MIT
