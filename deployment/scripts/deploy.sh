#!/usr/bin/env bash
# Deploys one commit of main on the server, and puts the old version back if the new one is unhealthy.
# Runs as root through the SSM document in ../ssm/deploy-document.json. Usage: deploy.sh <full commit sha>
set -euo pipefail

SHA="${1:-}"
ROOT="${DEPLOY_ROOT:-/home/ubuntu/your-nust}"
APP="$ROOT/app"
DEP="$ROOT/deployment"
OWNER="${DEPLOY_OWNER:-ubuntu}"
SITE="${DEPLOY_SITE:-yournust.duckdns.org}"
TRIES="${DEPLOY_TRIES:-30}"

say() { echo "[deploy] $*"; }
as_owner() { sudo -H -u "$OWNER" "$@"; }
app_git() { as_owner git -C "$APP" "$@"; }
compose() { (cd "$DEP" && docker compose --env-file .env -f docker-compose.prod.yml "$@"); }

# Each path is answered by a different service: core, campus, matching.
healthy() {
  local try path ok
  for ((try = 1; try <= TRIES; try++)); do
    ok=1
    for path in /api/health /api/cafeterias/summary /api/projects; do
      curl -fsS -m 5 -o /dev/null --resolve "$SITE:443:127.0.0.1" "https://$SITE$path" 2>/dev/null || ok=0
    done
    [ "$ok" = 1 ] && return 0
    sleep "${DEPLOY_WAIT:-4}"
  done
  return 1
}

[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { say "expected a full commit sha"; exit 2; }
exec 9>"${DEPLOY_LOCK:-/var/lock/your-nust-deploy.lock}"
flock -n 9 || { say "another deploy is running"; exit 3; }

app_git fetch -q --tags origin main
app_git merge-base --is-ancestor "$SHA" origin/main || { say "$SHA is not on main"; exit 4; }
[ -z "$(app_git status --porcelain --untracked-files=no)" ] || { say "the server's code has local edits, stopping"; exit 5; }
PREV="$(app_git rev-parse HEAD)"
if [ "$PREV" != "$SHA" ] && app_git merge-base --is-ancestor "$SHA" "$PREV"; then
  say "a newer version ($PREV) is already live, nothing to do"
  exit 0
fi

say "backing up the database"
backup_log="$(as_owner bash -c 'cd ~ && ./backup.sh' 2>&1)" || { say "backup failed, nothing was changed"; exit 6; }
[[ "$backup_log" == *"RESTORE TEST PASSED"* ]] || { say "the backup's restore test did not pass, nothing was changed"; exit 6; }

KEEP="$(mktemp -d)"
trap 'rm -rf "$KEEP"' EXIT
cp "$DEP/docker-compose.prod.yml" "$KEEP/compose"
cp "$DEP/nginx/default.conf" "$KEEP/nginx"

# cat keeps the file's owner and, for Nginx, the inode the running container has mounted.
start() { # start <commit> <compose file> <nginx file>
  app_git checkout -q --detach "$1" || return 1
  local conf_changed=0
  cmp -s "$3" "$DEP/nginx/default.conf" || conf_changed=1
  cat "$2" > "$DEP/docker-compose.prod.yml" || return 1
  cat "$3" > "$DEP/nginx/default.conf" || return 1
  compose config -q || return 1
  compose up -d --build --remove-orphans || return 1
  if [ "$conf_changed" = 1 ]; then compose restart proxy || return 1; fi
}

app_git show "$SHA:deployment/docker-compose.prod.yml" > "$KEEP/compose.new"
app_git show "$SHA:deployment/nginx/default.conf" > "$KEEP/nginx.new"

say "deploying $SHA (was $PREV)"
if start "$SHA" "$KEEP/compose.new" "$KEEP/nginx.new" > "$KEEP/log" 2>&1 && healthy; then
  docker image prune -f > /dev/null || true
  say "DEPLOYED $SHA"
  exit 0
fi

tail -n 40 "$KEEP/log"
say "the new version is not healthy, going back to $PREV"
if start "$PREV" "$KEEP/compose" "$KEEP/nginx" > "$KEEP/log" 2>&1 && healthy; then
  say "ROLLED BACK to $PREV"
else
  tail -n 40 "$KEEP/log"
  say "ROLLBACK FAILED, the site needs a person"
fi
exit 1
