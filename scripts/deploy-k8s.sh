#!/bin/bash
# Deploys one release to the local k3s cluster.   Usage: scripts/deploy-k8s.sh <short-sha>
# Flow: config + secrets from SSM -> database -> migration Job -> rolling update -> monitoring -> demo seed -> health check.
# If the migration fails the running version is untouched; if the rollout fails the previous version is restored.
set -euo pipefail
export HOME="${HOME:-/root}" KUBECONFIG=/etc/rancher/k3s/k3s.yaml
source /etc/mvp.conf
TAG="${1:?usage: deploy-k8s.sh <short-sha>}"
OWNER="$(echo "${GITHUB_REPO%%/*}" | tr '[:upper:]' '[:lower:]')"
BACKEND_IMAGE="ghcr.io/${OWNER}/mvp-backend"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

WORK="$(mktemp -d)"; chmod 700 "$WORK"; trap 'rm -rf "$WORK"' EXIT
umask 077

echo "== Waiting for the Kubernetes node"
kubectl wait --for=condition=Ready node --all --timeout=300s

echo "== Reading configuration from SSM ($SSM_PREFIX)"
ssm_to_env() {  # $1 = SSM sub-path; prints KEY=value lines (kubectl --from-env-file keeps them literal)
  aws ssm get-parameters-by-path --region "$AWS_REGION" --path "$SSM_PREFIX/$1" --with-decryption \
      --query 'Parameters[].[Name,Value]' --output text |
    while IFS=$'\t' read -r name value; do printf '%s=%s\n' "$(basename "$name")" "$value"; done
}
ssm_to_env config > "$WORK/config.env"
ssm_to_env secret > "$WORK/secret.env"
[ -s "$WORK/config.env" ] && [ -s "$WORK/secret.env" ] || { echo "ERROR: no parameters found under $SSM_PREFIX"; exit 1; }
get() { grep -m1 "^$1=" "$2" | cut -d= -f2-; }
PUBLIC_URL="$(get PUBLIC_URL "$WORK/config.env")"
GRAFANA_PW="$(get GRAFANA_ADMIN_PASSWORD "$WORK/secret.env")"
ORIGIN_VERIFY="$(get ORIGIN_VERIFY "$WORK/secret.env")"
grep -v '^GRAFANA_ADMIN_PASSWORD=' "$WORK/secret.env" > "$WORK/app-secret.env"

echo "== Namespaces, ConfigMaps, Secrets"
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl -n mvp create configmap mvp-env --from-env-file="$WORK/config.env" --dry-run=client -o yaml | kubectl apply -f -
kubectl -n mvp create secret generic mvp-secrets --from-env-file="$WORK/app-secret.env" --dry-run=client -o yaml | kubectl apply -f -
kubectl -n monitoring create secret generic grafana-admin --from-literal=admin-password="$GRAFANA_PW" --dry-run=client -o yaml | kubectl apply -f -
kubectl -n monitoring create configmap grafana-env --from-literal=GRAFANA_ROOT_URL="${PUBLIC_URL}/grafana/" --dry-run=client -o yaml | kubectl apply -f -

echo "== Image tags: ghcr.io/${OWNER}/mvp-*:${TAG}"
sed -i "s#REPLACE_OWNER#${OWNER}#g; s#newTag: .*#newTag: ${TAG}#g" k8s/kustomization.yaml

echo "== Database and storage"
kubectl apply -f k8s/pvc.yaml -f k8s/postgres.yaml
kubectl -n mvp rollout status statefulset/postgres --timeout=300s

echo "== Database migration (Job migrate-${TAG})"
kubectl -n mvp delete job -l app=migrate --ignore-not-found --wait=true
sed "s#__TAG__#${TAG}#g; s#__IMAGE__#${BACKEND_IMAGE}:${TAG}#g" k8s/jobs/migrate-job.yaml | kubectl apply -f -
if ! kubectl -n mvp wait --for=condition=complete "job/migrate-${TAG}" --timeout=300s; then
  echo "== MIGRATION FAILED: release stopped, the running version is untouched"
  kubectl -n mvp logs "job/migrate-${TAG}" --tail=80 || true
  kubectl -n mvp describe pod -l app=migrate | tail -30 || true
  exit 1
fi

echo "== Rolling update of the application"
kubectl apply -k k8s/
if ! kubectl -n mvp rollout status deployment/backend --timeout=300s \
   || ! kubectl -n mvp rollout status deployment/frontend --timeout=300s; then
  echo "== ROLLOUT FAILED: rolling back to the previous version (migrations are NOT reverted)"
  kubectl -n mvp get pods
  kubectl -n mvp rollout undo deployment/backend  || true
  kubectl -n mvp rollout undo deployment/frontend || true
  exit 1
fi

if [ "$(kubectl -n mvp get configmap mvp-config -o jsonpath='{.data.SEED_DEMO}')" = "True" ]; then
  echo "== Demo users and sample products (one user per role; password from the Secret)"
  kubectl -n mvp exec deploy/backend -- python manage.py seed_demo
fi

echo "== Observability stack (Prometheus, Loki, Promtail, Grafana, node-exporter)"
kubectl kustomize monitoring | kubectl apply -f -

echo "== Health check through the ingress (same path CloudFront uses)"
for _ in $(seq 1 24); do
  if curl -fsS -m 5 -H "X-Origin-Verify: ${ORIGIN_VERIFY}" http://127.0.0.1/api/health/ | grep -q '"status":"ok"'; then
    echo "== DEPLOY OK: ${TAG}"
    kubectl get pods -A -o wide
    exit 0
  fi
  sleep 5
done
echo "== HEALTH CHECK FAILED"
kubectl -n mvp get pods
kubectl -n mvp logs deployment/backend --tail=60 || true
exit 1
