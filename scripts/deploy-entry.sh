#!/bin/bash
# Installed at /opt/mvp/deploy.sh by Terraform (cloud-init). CI calls it through AWS SSM Run Command:
#     /opt/mvp/deploy.sh <full 40-char commit SHA>
# It fetches that exact commit from the PUBLIC GitHub repository (so manifests and deploy logic are versioned with the
# code) and hands over to scripts/deploy-k8s.sh. This file is deliberately tiny and rarely changes.
set -euo pipefail
export HOME="${HOME:-/root}"
source /etc/mvp.conf                 # GITHUB_REPO, SSM_PREFIX, AWS_REGION
SHA="${1:?usage: deploy.sh <full commit sha>}"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "ERROR: need a full 40-character commit SHA, got '$SHA'"; exit 1; }

cd /opt/mvp
for _ in $(seq 1 90); do [ -f .ready ] && break; sleep 5; done
[ -f .ready ] || { echo "ERROR: instance bootstrap has not finished (see /var/log/mvp-bootstrap.log)"; exit 1; }

[ -d repo/.git ] || { git init -q repo; git -C repo remote add origin "https://github.com/${GITHUB_REPO}.git"; }
git -C repo fetch --depth 1 origin "$SHA"
git -C repo checkout -q -f FETCH_HEAD
exec bash repo/scripts/deploy-k8s.sh "${SHA:0:7}"
