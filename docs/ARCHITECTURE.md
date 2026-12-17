# Architecture

![Architecture](architecture.svg)

(Open `architecture.svg` in a browser and use *Print -> Save as PDF*, or screenshot it, for the submission.)

## Flow

1. A developer pushes a **feature branch** and opens a **Pull Request**; `cicd.yml` runs lint, tests, security and manifest checks.
2. After review the PR is merged into the protected `main` branch. The workflow then builds two images, scans them with **Trivy** and pushes them to
   **GHCR** as `latest` and `<7-char sha>`.
3. The deploy job gets short-lived AWS credentials through **GitHub OIDC** and runs `/opt/mvp/deploy.sh <sha>` on the server through **AWS SSM**. That script
   fetches the commit's manifests from the public repository, creates ConfigMaps and Secrets from **SSM Parameter Store**, runs the **migration Job**, performs a
   **rolling update** and applies the monitoring stack. A failed rollout triggers `kubectl rollout undo`.
4. Users reach the app through **CloudFront** (free HTTPS) -> **Traefik Ingress** -> `frontend` (nginx + React) -> `backend` (Django/gunicorn) -> `postgres`.
5. **Prometheus** scrapes `backend:/metrics`, node-exporter and cAdvisor; **Promtail** ships pod logs to **Loki**; **Grafana** (under `/grafana/`) shows both.

## Why these choices

| Decision | Reason |
|---|---|
| k3s on one EC2 server | Real Kubernetes (the assignment allows K3s); EKS is billed hourly and not Free-Plan friendly |
| `c7i-flex.large` (4 GB) | Smallest Free-Plan-eligible size with enough RAM for k3s + PostgreSQL + the app + Prometheus/Loki/Grafana; paid from AWS credits |
| CloudFront | Free HTTPS URL without buying a domain; the server accepts only CloudFront IPs plus a secret header |
| GHCR | Free, integrated with GitHub, needs no extra credentials (`GITHUB_TOKEN`) |
| Deploy over SSM | No SSH port and no kubeconfig stored in GitHub |
| Token authentication | Simple, no cookies, so no CSRF surface in an API consumed by one SPA |
| One gunicorn worker per pod | Keeps the in-process Prometheus counters complete; scale with replicas |
| Migration as a Job | Replicas never migrate concurrently; if it fails the old version keeps serving |
| PostgreSQL as a StatefulSet | Keeps the whole MVP in the cluster at no extra cost (production would use a managed database) |

## Kubernetes objects

| Namespace | Objects |
|---|---|
| `mvp` | Deployments `frontend`(2), `backend`(2); StatefulSet `postgres`; Services (ClusterIP); Ingress; ConfigMaps `mvp-config`, `mvp-env`; Secret `mvp-secrets`; PVC `mvp-media`; Job `migrate-<sha>` |
| `monitoring` | Deployments `prometheus`, `loki`, `grafana`; DaemonSets `promtail`, `node-exporter`; ConfigMaps (configs + dashboard); Secret `grafana-admin` |
