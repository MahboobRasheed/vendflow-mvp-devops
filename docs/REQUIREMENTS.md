# Requirement traceability: professor's Phase-2 guide -> this repository

**How to read the status column**
- **Verified** = I executed it in my build environment and it passed (details below).
- **Written** = implemented and statically checked only; it becomes true when you run it. The "Evidence" column says what to capture.

## What was actually executed while building this (and what was not)

| Executed and passed | Where |
|---|---|
| Backend test suite: **24 tests** (full 12-step workflow, roles, rules, uploads, extraction, health, metrics) | Django test runner, SQLite |
| **End-to-end smoke test** over real HTTP (4 roles, tender to paid FBR invoice) | live Django server, SQLite |
| Frontend: **18 tests** (React components rendered in jsdom) and **ESLint clean** | Node 22 with a local jsdom/Babel harness running the same test files |
| YAML/JSON/shell/SVG syntax, Terraform wiring checks, Python compile, unused-import check | static |

| **Not** executed (no Docker, Kubernetes, Terraform, PostgreSQL or internet in my environment) | First real run |
|---|---|
| `docker compose up --build`, both Docker builds | your laptop / CI |
| Tests on **PostgreSQL**, `vite build`, real **Vitest** run, `ruff`, Trivy, gitleaks | GitHub Actions |
| `kubectl`/k3s deployment, Prometheus/Loki/Grafana, alert firing | the AWS server |
| `terraform validate/plan/apply`, GitHub OIDC, SSM deploy | CI (`validate`) and your machine |

## Mandatory stack

| Requirement | Where | Status | Evidence |
|---|---|---|---|
| GitHub version control + repository management | `.github/`, PR workflow | Written | PR history, branch ruleset screenshot |
| Docker containerisation | `docker/*.Dockerfile`, `docker-compose.yml` | Written | `docker compose ps` |
| Kubernetes orchestration | `k8s/`, `monitoring/` on k3s | Written | `kubectl get pods -A` |
| GitHub Actions CI/CD with live update verification | `.github/workflows/cicd.yml` | Written | green run + live version change |
| Prometheus + Grafana + Loki | `monitoring/` | Written | dashboard screenshots |

## Task by task

| Task | Requirement | Implementation | Status |
|---|---|---|---|
| 2.1 | Folders `/src /docker /k8s /.github/workflows /monitoring` | exactly these (+ `scripts`, `terraform`, `docs`) | Verified (structure) |
| 2.1 | Branch protection, PR-only to `main` | a GitHub setting: [GETTING_STARTED.md](GETTING_STARTED.md) section 9 | Written (you set it) |
| 2.1 | No secrets in repo | `.gitignore`, gitleaks in CI, secrets only in SSM and K8s Secrets, OIDC (no AWS keys) | Written |
| 2.2 | Multi-stage Dockerfiles | `docker/backend.Dockerfile`, `docker/frontend.Dockerfile` | Written |
| 2.2 | Non-root | backend user `app` (uid 1000); `nginx-unprivileged` | Written |
| 2.2 | `docker compose up --build` | `docker-compose.yml` (PostgreSQL + Django + React) | Written |
| 2.2 | Registry publishing, `latest` + short SHA | GHCR step in `cicd.yml` | Written |
| 2.3 | Deployments: replicas, image, ports, env, probes | `k8s/backend.yaml`, `frontend.yaml`, `postgres.yaml` | Written |
| 2.3 | Services (ClusterIP) + Ingress | `k8s/*.yaml`, `k8s/ingress.yaml` (Traefik) | Written |
| 2.3 | ConfigMaps and Secrets | `k8s/configmap.yaml`; Secret generated at deploy (`secret.example.yaml` documents it) | Written |
| 2.3 | Cluster | k3s on EC2 (Terraform) | Written |
| 2.4 | `cicd.yml`, lint/test/build/Trivy/push | `.github/workflows/cicd.yml` | Written |
| 2.4 | Automatic CD without manual steps | job `deploy`: OIDC -> SSM -> `kubectl apply`, rolling update | Written |
| 2.5 | Version string in UI/API | `VERSION` -> UI footer (visible on every page) + `/api/health/` | **Verified in tests**: footer rendering, build stamping and `/api/health/` version |
| 2.5 | Live change flows through the pipeline | [GETTING_STARTED.md](GETTING_STARTED.md) section 12; the pipeline's "verify live" step checks API and UI | Written |
| 2.6 | `/metrics` | `apps/core/metrics.py` | **Verified** (tests + live server) |
| 2.6 | Prometheus scrapes app, pods, nodes | `monitoring/config/prometheus.yml` | Written |
| 2.6 | Loki + Promtail | `monitoring/manifests/loki.yaml`, `promtail.yaml` | Written |
| 2.6 | Grafana dashboard (a)-(d) | `monitoring/dashboards/mvp.json` (13 panels labelled a-d) | Written |
| 2.6 | Alert rule 5xx > 5% for 2 min | `monitoring/config/rules.yml` | Written |
| MVP | Product functionality | 12-step workflow, 5 roles | **Verified** (24 backend + 18 frontend tests, e2e smoke) |

## Submission deliverables

| # | Deliverable | How to produce it |
|---|---|---|
| 1 | Public GitHub repo URL | make the repository public |
| 2 | Live endpoint | `terraform output app_url` |
| 3 | Grafana access | `<app_url>/grafana/d/mvp-overview` (anonymous read-only) plus `monitoring/dashboards/mvp.json` and screenshots |
| 4 | Architecture diagram | `docs/architecture.svg` |
| 5 | 3-5 min demo video | script in [GETTING_STARTED.md](GETTING_STARTED.md) section 13 |
| 6 | README | `README.md` (setup, API, architecture, team table: fill in your names) |

## Deviations to be aware of

1. **Hosting:** k3s on one AWS server paid from Free-Plan credits (about $3/day while running), not a permanently free service. If your professor requires zero credits,
   run the same manifests on local Kind/Minikube.
2. **GitHub Repository Secrets:** sensitive values live in AWS SSM SecureString and Kubernetes Secrets; the pipeline needs no stored secret (OIDC + `GITHUB_TOKEN`).
   If the course insists on GitHub Secrets, ask me to wire it that way.
3. **Grafana is publicly readable** (anonymous Viewer) so evaluators can open the link; turn off for anything beyond a demo.
4. **Tender analysis** is a rules engine and FBR is simulated: stated openly as MVP scope, not hidden.
