# Step-by-step guide (Windows, beginner friendly)

Everything happens in **`C:\DevOps-MVP`**, a folder that belongs only to this project. Commands are for **PowerShell**; the easiest way to run them is
the terminal inside VS Code (**Ctrl + `**), which opens already in the project folder.

> **Honesty note.** The code, tests and workflow were checked as described in [REQUIREMENTS.md](REQUIREMENTS.md). Docker, PostgreSQL, Kubernetes, Terraform and
> GitHub Actions were **not** run by the author of these files, so expect to fix a few first-run issues. Section 16 lists the likely ones. Never show your professor
> a result you have not seen yourself.

## 1. What you have

A complete project: Django API + React UI + PostgreSQL, Dockerfiles, Kubernetes manifests, a GitHub Actions pipeline, Prometheus/Grafana/Loki configuration and
Terraform to create the cloud server. Read [README.md](../README.md) first (5 minutes).

## 2. Install the tools

| Tool | Why | Link | Verify |
|---|---|---|---|
| Git | version control | https://git-scm.com/download/win | `git --version` |
| VS Code | editor and terminal | https://code.visualstudio.com/download | `code --version` |
| **Docker Desktop** | runs the whole app in containers | https://www.docker.com/products/docker-desktop/ | `docker --version`, `docker compose version`, `docker run --rm hello-world` |
| Terraform (section 10) | creates the cloud server | https://developer.hashicorp.com/terraform/install | `terraform version` |
| AWS CLI (section 10) | lets Terraform talk to AWS | https://aws.amazon.com/cli/ | `aws --version` |

You do **not** need Python or Node on your laptop: Docker runs everything. Install Docker Desktop with the default "Use WSL 2" option and restart if asked.
If Docker says virtualization is disabled, enable "Virtualization" in your BIOS (search your laptop model + "enable virtualization").

## 3. Put the project in `C:\DevOps-MVP` and open it in VS Code

The folder should already exist and be open in VS Code. Extract the ZIP **into it** (the ZIP has no extra top folder):

```powershell
Expand-Archive -Path "$HOME\Downloads\vendflow-mvp-devops.zip" -DestinationPath C:\DevOps-MVP -Force
cd C:\DevOps-MVP
Get-ChildItem -Force
```
Expected: `.github`, `docker`, `docs`, `k8s`, `monitoring`, `scripts`, `src`, `terraform`, `docker-compose.yml`, `README.md`, `VERSION`, ... and the `.git` folder you created earlier.
In VS Code the Explorer on the left shows the same files. If it still looks empty, click the refresh icon.

## 4. Run the whole app locally with one command

```powershell
Copy-Item .env.example .env
code .env        # change the three placeholder values (any text, DEMO_PASSWORD at least 8 characters), save
docker compose up --build
```
The first build takes 5-10 minutes (it downloads images and installs packages). You will see PostgreSQL, Django migrations, `Demo data ready: 5 users, 5 products.`
and gunicorn start. When it settles, open **http://localhost:8080**. Also check http://localhost:8080/api/health/ shows `"status":"ok"`.
Stop with **Ctrl+C**, then `docker compose down` (add `-v` to also delete the database).

## 5. Try the product (this is also your demo)

Sign in with username `sales` and the `DEMO_PASSWORD` you chose. Other users: `director`, `inventory`, `accounts`, `admin`.

1. **sales** -> Tenders -> fill the form, paste the text of [`docs/SAMPLE_TENDER.txt`](SAMPLE_TENDER.txt) -> *Upload tender* -> *Run AI analysis* (3 items found, matched to the catalogue).
2. Correct anything if you like -> *Confirm: the items are correct* (human checkpoint) -> *Generate quotation* -> *Send to director for approval*.
3. Sign out, sign in as **director** -> Quotations -> open it -> *Approve*.
4. Sign in as **sales** -> open the quotation -> *Customer accepted* -> *Create sales order*. The order shows a **purchase requirement**: the catalogue has only 3 switches, 4 are needed.
5. Sign in as **inventory** -> open the order -> *Mark stock received* -> *Deliver*.
6. Sign in as **accounts** -> open the order -> *Create invoice* -> *Submit to FBR* (simulated) -> record payments until it is *Paid*.
7. Dashboard shows receivables falling to zero.

Automated version of the same flow: `python scripts/e2e_smoke.py http://localhost:8080 <DEMO_PASSWORD>` (needs Python; CI runs it for you).

## 6. Git: your first commit

```powershell
cd C:\DevOps-MVP
git status                    # lists new files; .env must NOT appear (it is git-ignored)
git add .                     # stage everything not ignored
git status                    # check again: no .env, no node_modules
git commit -m "VendFlow MVP with Docker, Kubernetes, CI/CD and monitoring"
git branch -M main
```
`git status` shows what changed, `git add` selects it, `git commit` saves a snapshot, `git branch -M main` names the branch `main`.
**If `.env` appears in the list, stop** and tell me: it contains your passwords and must never be committed.

## 7. GitHub: create the public repository and push

1. Create an account at https://github.com/signup if needed. Click **New repository**.
2. Name: `vendflow-devops-mvp`. Description: `VendFlow MVP: tender-to-FBR workflow with Docker, Kubernetes, CI/CD and monitoring`. Visibility: **Public**.
   Do **not** tick "Add a README" or `.gitignore` (the project has them). Click **Create repository**.
3. In PowerShell (replace `YOUR-USER`):
```powershell
git remote add origin https://github.com/YOUR-USER/vendflow-devops-mvp.git
git push -u origin main
```
A browser window may ask you to sign in to GitHub. Refresh the repository page: all folders and files should be there. Open `.github/workflows/cicd.yml` to confirm the pipeline file arrived.
Errors: `remote origin already exists` -> `git remote set-url origin <url>`; `Authentication failed` -> sign in again through the browser prompt.

## 8. Watch the pipeline run

GitHub -> your repository -> **Actions** -> **CI/CD** run. Jobs: Lint, Unit tests (Django + PostgreSQL), Unit tests (React), Secret scan, Validate manifests + Terraform,
Docker Compose integration test, then Build/scan/push. The `deploy` job is skipped until section 11.
If something is red, open the job, copy the failing lines and send them to me: first runs often need small fixes. A green run publishes two images to
**Packages** (right side of your GitHub profile): `mvp-backend` and `mvp-frontend`.

## 9. Branch protection and the Pull Request workflow (professor's Task 2.1)

After the first green run: repository **Settings -> Branches -> Add branch ruleset** (or *Add rule*) for `main`: require a pull request before merging (set approvals to 1
if a teammate can review, otherwise 0 and explain it), **require status checks** (add `Lint`, `Unit tests (Django + PostgreSQL)`, `Unit tests (React) + build`, `Docker Compose integration test`),
block force pushes. Screenshot it. From now on, never commit on `main`:
```powershell
git checkout -b feature/my-change
# edit files
git add . ; git commit -m "describe the change"
git push -u origin feature/my-change      # then click "Compare & pull request" on GitHub, wait for green checks, merge
git checkout main ; git pull
```
Also make both packages public (needed by the cluster): GitHub profile -> **Packages** -> `mvp-backend` -> *Package settings* -> *Change visibility* -> **Public**; repeat for `mvp-frontend`.

## 10. Create the cloud server (costs AWS credits)

Prerequisite: a **new AWS account on the Free plan, never upgraded** (see [COST.md](COST.md)). In the AWS console create an IAM user with administrator access and an access key, then:
```powershell
winget install Hashicorp.Terraform Amazon.AWSCLI      # restart PowerShell afterwards
aws configure                                          # paste the access key, secret, region us-east-1, output json
cd C:\DevOps-MVP\terraform\envs\demo
Copy-Item terraform.tfvars.example terraform.tfvars
code terraform.tfvars                                  # set github_repo = "YOUR-USER/vendflow-devops-mvp" and alert_email
terraform init
terraform plan -out tfplan
```
**Read the plan.** It should create: 1 EC2 instance (`c7i-flex.large`), security group, IAM roles, 1 CloudFront distribution, SSM parameters, the GitHub OIDC role and 1 budget.
There must be **no** NAT gateway, load balancer, RDS or EKS. Send me the plan if unsure. Then:
```powershell
terraform apply tfplan
terraform output
```
CloudFront takes 10-15 minutes, and the server needs about 8 more minutes to install Kubernetes. Cost is about $3/day from credits; destroy it as soon as grading is over.

## 11. First deployment

1. GitHub repo -> **Settings -> Secrets and variables -> Actions -> Variables** -> add `AWS_ROLE_ARN`, `AWS_REGION`, `APP_URL` with the values from `terraform output` (no secrets are needed).
2. **Actions -> CI/CD -> latest run on main -> Re-run all jobs.** The `deploy` job waits for the server, then pulls the images, migrates the database, rolls out the pods, creates the demo
   users and starts the monitoring stack. The first run takes 5-10 minutes. If it fails with "could not reach the instance through SSM", wait two minutes and re-run.
3. Open `APP_URL` (HTTPS padlock). Sign in as `sales` with `terraform output -raw demo_password`.
4. Grafana: `APP_URL/grafana/d/mvp-overview` (read-only for everyone); admin login `admin` + `terraform output -raw grafana_admin_password`.

## 12. The professor's live verification test (Task 2.5)

1. Show the live footer **App Version: v1.0.0** and `APP_URL/api/health/` containing `"version":"v1.0.0"`.
2. Create a branch, edit the single line in the `VERSION` file to `v1.0.1 - Live Change Verified`, push, open a PR, merge it into `main`.
3. Open **Actions**: lint -> test -> build -> scan -> push -> deploy -> verify turn green.
4. Optional proof of zero downtime, before merging: `while ($true) { (Invoke-WebRequest -UseBasicParsing "$APP_URL/api/health/").StatusCode; Start-Sleep 1 }` keeps printing `200`.
5. Refresh the live URL: the footer and `/api/health/` now show the new text. Nobody touched the cluster.

## 13. Demo video (3-5 minutes, unedited)

(a) walk the workflow from section 5 on the live URL (about 90 s) - (b) edit `VERSION` through a PR into `main` - (c) show the pipeline running - (d) refresh the live URL showing the new version - (e) show Grafana
(request rate, latency, the log search panel) updating.

## 14. Observability demo and the alert

Grafana dashboard **MVP - Overview** has panels (a) request rate and P95/P99 latency, (b) 5xx error rate, (c) node/pod CPU and memory, (d) live Loki log search (type `request` or a username in *Log search*).
To trigger the alert, make errors for about 4 minutes:
```powershell
while ($true) { try { Invoke-WebRequest -UseBasicParsing "$APP_URL/api/debug/error/" | Out-Null } catch {}; Start-Sleep 1 }
```
The 5xx panel rises above the 5% line and **Firing alerts** becomes 1 (rule `HighHttp5xxErrorRate`, "for 2m"). Stop the loop and it clears. (`/api/debug/error/` is a demo-only switch in `k8s/configmap.yaml`.)
Take screenshots and keep `monitoring/dashboards/mvp.json` as the exported dashboard.

## 15. Clean up right after grading

```powershell
cd C:\DevOps-MVP\terraform\envs\demo ; terraform destroy
```
Then check the AWS console shows no `devops-mvp` EC2 instance, CloudFront distribution, SSM parameters or IAM roles, delete the GitHub variables and the temporary IAM access key.
Keep `terraform.tfstate` until destroy has finished.

## 16. Troubleshooting

| Symptom | Likely cause -> fix |
|---|---|
| `docker compose` says a variable is required | you skipped `Copy-Item .env.example .env`, or left a value empty |
| Docker: "error during connect" | Docker Desktop is not running: start it and wait for the whale icon to stop animating |
| Port 8080 already in use | stop the other program, or change `"8080:8080"` in `docker-compose.yml` |
| First build seems stuck | it is downloading; the first build can take 10 minutes |
| `npm install` fails in the Docker build | temporary network problem: re-run `docker compose up --build` |
| CI: ruff / ESLint failures | read the line it names and fix it; send me the log if unsure |
| CI: `makemigrations --check` fails | you changed a model: `python manage.py makemigrations` and commit the new file |
| CI: Trivy CRITICAL | bump the named package or base image and re-run |
| `terraform apply`: instance type not eligible | use `m7i-flex.large` in `terraform.tfvars`; check `aws ec2 describe-instance-types --filters Name=free-tier-eligible,Values=true` |
| Deploy: pods `ImagePullBackOff` | the GHCR packages are still private (section 9) |
| Deploy: "could not reach the instance through SSM" | the server is still booting: wait and re-run the job |
| Site shows 403 | secret header mismatch between CloudFront and the server: re-run the deploy job |
| Sign-in says invalid password on the live site | use `terraform output -raw demo_password`; the demo users are re-created on every deploy |
| Grafana empty | `kubectl -n monitoring get pods` on the server (Session Manager) should show everything Running |
| No logs in the Loki panel | wait 1-2 minutes after deploy; check `kubectl -n monitoring logs ds/promtail` |

Useful commands on the server (AWS Console -> EC2 -> your instance -> Connect -> Session Manager): `sudo -i`, `export KUBECONFIG=/etc/rancher/k3s/k3s.yaml`,
`kubectl get pods -A`, `kubectl -n mvp logs deploy/backend --tail=50`, `kubectl -n mvp rollout undo deploy/backend` (manual rollback).
