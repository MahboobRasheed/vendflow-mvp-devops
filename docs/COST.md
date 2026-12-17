# Cost and Free Tier

**Goal: $0 out of pocket.** Figures are estimates; confirm in *Billing -> Credits*.

- New AWS accounts (created on/after 15 July 2025) on the **Free plan** receive $100 of credits (+ up to $100 more for activities); the plan ends after 6 months or
  when credits run out. On the Free plan AWS suspends the account instead of billing you.
- Upgrading to the Paid plan or joining an AWS Organization removes that protection. Never click "Upgrade".
- Kubernetes plus PostgreSQL, the app and Prometheus/Loki/Grafana does not fit in 2 GB, so the server is **`c7i-flex.large` (4 GB, Free-Plan eligible)**;
  `m7i-flex.large` (8 GB) is the roomier alternative.

| Item | Estimate |
|---|---|
| EC2 `c7i-flex.large`, running | roughly **$2.5/day** from credits (check the current price in the console) |
| Public IPv4 + 30 GB disk | ~$0.2/day |
| CloudFront, SSM, GHCR, GitHub Actions (public repo) | free allowances |
| **Whole stack** | **about $3/day**; a 7-day window is about $21 of the $100 credit |

Create the stack close to the demo, `terraform destroy` afterwards, and never leave it running for weeks. A stopped instance still pays for its disk: destroy instead.
If your professor requires zero credit use, the same `k8s/` and `monitoring/` manifests run unchanged on a local Kind/Minikube cluster.
