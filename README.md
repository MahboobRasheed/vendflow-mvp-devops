# VendFlow MVP: tender to FBR invoice, with a complete DevOps pipeline

**VendFlow** is a supplier-side workflow platform for Pakistani electronics/IT suppliers who bid on tenders: AI-assisted tender
analysis, quotations, director approval, orders, inventory and purchasing, delivery, FBR digital invoicing and payments.
This repository is the **DevOps course Phase-2 MVP**: React + Django + PostgreSQL, containerised with Docker, orchestrated with
Kubernetes (k3s), delivered by GitHub Actions and observed with Prometheus, Grafana and Loki.

> **Live app:** `<APP_URL>` &nbsp;|&nbsp; **Grafana:** `<APP_URL>/grafana/d/mvp-overview` &nbsp;|&nbsp; footer of every page shows `App Version: ...`
> (fill in after deployment, see [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md))

## The pitched workflow and what this MVP implements

| # | Pitch step | Actor | In the MVP |
|---|---|---|---|
| 1 | Tender upload | Sales | Upload a `.pdf`/`.txt` or paste the tender text |
| 2 | AI tender analysis | System | Rules engine extracts items, quantities, deadline, eligibility conditions (same interface an LLM could plug into) |
| 3 | **Human verification** | Sales | Editable table; nothing moves on until a person confirms |
| 4 | Quotation generation | Sales | Priced from the product catalogue, editable |
| 5 | **Director approval** | Management | Approve, or reject with a reason |
| 6 | Customer decision | Customer | Accepted / rejected is recorded with a note |
| 7 | Sales order | Sales | Created from an accepted quotation |
| 8 | Inventory / purchasing | Inventory | Shortages create purchase requirements automatically; "stock received" closes them |
| 9 | Delivery | Inventory | Blocked until stock is sufficient; deducts stock |
| 10 | Invoice | Accounts | Adds 18% sales tax (configurable) |
| 11 | FBR compliance | Accounts | **Simulated** FBR submission (`FBR_MODE=mock`); no live FBR credentials in the MVP |
| 12 | Accounts & reports | Accounts, management | Payments (partial/full), receivables, dashboard. Payables and exports are out of scope |

Role-based access: `ADMIN`, `SALES`, `DIRECTOR`, `INVENTORY`, `ACCOUNTS` (enforced by the API, not just hidden in the UI).

## Architecture

![Architecture](docs/architecture.svg)

`GitHub -> GitHub Actions (lint, test, build, scan, push, deploy) -> GHCR -> Kubernetes (k3s on one AWS EC2 server) -> Prometheus / Loki / Grafana`
Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Repository layout

```
src/backend/       Django REST API (+ /metrics), 24 tests
src/frontend/      React (Vite) UI, 18 tests, version footer
docker/            Multi-stage, non-root Dockerfiles + nginx template
docker-compose.yml One-command local stack (PostgreSQL + Django + React/nginx)
k8s/               Deployments, Services, Ingress, ConfigMaps, PVCs, PostgreSQL StatefulSet, migration Job
monitoring/        Prometheus, Loki, Promtail, Grafana, node-exporter, dashboard JSON, alert rule
.github/workflows/ cicd.yml (CI/CD) and rollback.yml
scripts/           deploy-k8s.sh (runs on the node), e2e_smoke.py (whole workflow over HTTP)
terraform/         Optional IaC: EC2 + k3s, CloudFront HTTPS, SSM secrets, GitHub OIDC role
VERSION            The version string shown in the UI footer and /api/health/
docs/              Step-by-step guide, architecture, requirement traceability, cost, sample tender
```

## Run locally (one command)

```powershell
Copy-Item .env.example .env        # then edit the placeholder passwords
docker compose up --build
# App http://localhost:8080   Health http://localhost:8080/api/health/
# Sign in as admin / sales / director / inventory / accounts with DEMO_PASSWORD from .env
```
Try the workflow with [docs/SAMPLE_TENDER.txt](docs/SAMPLE_TENDER.txt), or run the automated version:
`python scripts/e2e_smoke.py http://localhost:8080 <DEMO_PASSWORD>`

## Tests

| Layer | Command | What it covers |
|---|---|---|
| Backend (24 tests) | `cd src/backend; python manage.py test` (set `DATABASE_ENGINE=sqlite DJANGO_DEBUG=True` for a quick run without PostgreSQL) | full 12-step workflow, role permissions, business rules, uploads, extraction, health, metrics |
| Frontend (18 tests) | `cd src/frontend; npm install; npm test` | API client, login flow, role-dependent buttons, verification and approval screens |
| End to end | `python scripts/e2e_smoke.py <url> <password>` | the whole workflow through the real HTTP stack |

## API (all under `/api/`, token authentication: `Authorization: Token <token>`)

| Endpoint | Purpose | Who may change data |
|---|---|---|
| `POST auth/login/`, `POST auth/logout/`, `GET auth/me/` | sign in/out, current user | everyone |
| `GET health/` | status, database check, **version** | public |
| `GET /metrics` | Prometheus metrics (**internal only**, never routed publicly) | n/a |
| `GET dashboard/` | counts, receivables, low stock | read: everyone |
| `GET/POST/PUT/DELETE products/` | catalogue and stock | INVENTORY |
| `GET/POST tenders/`, `POST tenders/{id}/analyze/`, `verify/`, `generate-quotation/`, `GET tenders/{id}/document/` | steps 1-4 | SALES |
| `GET quotations/`, `PUT {id}/items/`, `POST {id}/submit/`, `customer-decision/`, `create-order/` | steps 4, 6, 7 | SALES |
| `POST quotations/{id}/approve/`, `reject/` | step 5 | DIRECTOR |
| `GET orders/`, `POST orders/{id}/deliver/` | steps 7, 9 | INVENTORY |
| `GET purchase-requirements/`, `POST {id}/receive/` | step 8 | INVENTORY |
| `POST orders/{id}/invoice/`, `GET invoices/`, `POST invoices/{id}/submit-fbr/`, `POST invoices/{id}/payments/` | steps 10-12 | ACCOUNTS |

`ADMIN` may perform every step. Errors are returned as `{"error": "..."}` with a meaningful status (400 invalid input, 401/403 not allowed, 409 workflow rule).

## CI/CD (`.github/workflows/cicd.yml`)

Pull requests run the checks. A merge to `main` also builds, scans, publishes and deploys:
`lint -> test (Django on PostgreSQL, React) -> secret scan -> manifest validation -> Docker Compose end-to-end test -> build -> Trivy scan -> push to GHCR (latest + short SHA) -> deploy via AWS SSM -> verify the new version is live (API and UI)`.
The deploy runs a database-migration Job, then a zero-downtime rolling update (`maxUnavailable: 0`, readiness probes), and rolls back automatically if the rollout fails.

## Observability

The backend exposes `mvp_http_requests_total`, `mvp_http_request_duration_seconds` and `mvp_business_events_total` at `/metrics`. Prometheus scrapes the
app pods, node-exporter and cAdvisor; Promtail ships every pod's logs to Loki; the Grafana dashboard **MVP - Overview** shows
(a) request rate and P95/P99 latency, (b) 5xx error rate, (c) node and pod CPU/memory, (d) a live Loki log search. Alert rule
`HighHttp5xxErrorRate` fires when more than 5% of requests fail for 2 minutes.

## Team contributions

| Member (SAP) | Contribution |
|---|---|
| _name (SAP)_ | _e.g. Django backend and tests_ |
| _name (SAP)_ | _e.g. React frontend_ |
| _name (SAP)_ | _e.g. Docker, CI/CD pipeline_ |
| _name (SAP)_ | _e.g. Kubernetes, monitoring, documentation_ |

## Known limitations (MVP scope)

Tender analysis is rule-based on text (PDFs are stored, but their text is not extracted: paste it or upload `.txt`); FBR is simulated; no payables or
report exports; single server (no high availability); PostgreSQL and uploads live on one disk without backups; the CloudFront-to-server hop is HTTP
(restricted by security group and a secret header).
