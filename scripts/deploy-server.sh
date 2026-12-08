#!/usr/bin/env bash
# Deploys the docs site to the blog server. Public address commmerce.com/commmerceui/ (Cloudflare Worker -> /blog/commmerceui/ here).
# Runs from /etc/cron.d/commmerce-ui every 5 minutes as the unprivileged user commmerce-deploy (never root: it refuses).
# Does nothing unless origin/main has a new commit.
# Build happens in a fresh release folder; the live symlink only moves after a successful build,
# so a broken commit leaves the previous version online.
#
# Two phases, because `git reset` rewrites this very file:
#   1. update: runs from a private copy, fetches and resets the checkout to origin/main
#   2. build:  the freshly checked-out script builds and publishes that commit
#
# Safety (review R8):
# - Runs as a user that can write only its checkout, its state folder and $WWW; refuses to run as root.
# - The script copy and the lock live in a state folder only that user can open (mode 700), never in /tmp. One lock
#   is held from the fetch through the build to the switch.
# - A published /v/<version>/ is made read-only (see the owner steps for making it root-owned).
# - `npm ci --ignore-scripts`: no dependency install script runs on this server.
# - COMMMERCE_DEPLOY_VERIFY=1 deploys only commits whose signature `git verify-commit` accepts
#   (gpg.ssh.allowedSignersFile in the checkout's git config lists the signers).
# Paths can be moved with COMMMERCE_DEPLOY_REPO, COMMMERCE_DEPLOY_WWW and COMMMERCE_DEPLOY_STATE.
set -euo pipefail

REPO=${COMMMERCE_DEPLOY_REPO:-$HOME/commmerce-ui}
WWW=${COMMMERCE_DEPLOY_WWW:-/var/www/commmerce-ui}
STATE=${COMMMERCE_DEPLOY_STATE:-$HOME/.local/state/commmerce-ui-deploy}
KEEP=5
MODE=${1:-update}

if [ "$(id -u)" = 0 ]; then
  echo "deploy-server.sh: refusing to run as root; run it as the commmerce-deploy user" >&2
  exit 1
fi
umask 022
# The state folder: ours, not a symbolic link, and closed to everyone else.
mkdir -p -m 700 "$STATE"
if [ -L "$STATE" ] || [ ! -O "$STATE" ]; then
  echo "deploy-server.sh: $STATE must be a folder owned by $(id -un), not a link" >&2
  exit 1
fi
chmod 700 "$STATE"

if [ "$MODE" = "update" ] || [ "$MODE" = "--force" ]; then
  if [ "${DEPLOY_FROM_COPY:-}" != 1 ]; then
    COPY=$(mktemp "$STATE/deploy.XXXXXXXX")
    cp "$0" "$COPY"
    DEPLOY_FROM_COPY=1 DEPLOY_COPY="$COPY" exec bash "$COPY" "$MODE"
  fi
  rm -f "${DEPLOY_COPY:-}"   # bash keeps the open file; nothing is left behind
  exec 9>"$STATE/update.lock"
  flock -n 9 || exit 0
  cd "$REPO"
  git fetch -q origin main
  NEW=$(git rev-parse origin/main)
  CUR=$(cat "$WWW/current/.commit" 2>/dev/null || echo none)
  [ "$NEW" = "$CUR" ] && [ "$MODE" != "--force" ] && exit 0
  if [ "${COMMMERCE_DEPLOY_VERIFY:-}" = 1 ] && ! git verify-commit "$NEW" >/dev/null 2>&1; then
    echo "[$(date -u +%FT%TZ)] ${NEW:0:7} has no signature git accepts; not deploying" >&2
    exit 1
  fi
  echo "[$(date -u +%FT%TZ)] deploying ${NEW:0:7} (was ${CUR:0:7})"
  git reset -q --hard "$NEW"
  # The build inherits fd 9, so the one lock is held from the fetch to the switch: another run can't reset the
  # checkout under a build in progress (review P29).
  DEPLOY_LOCK_HELD=1 exec bash "$REPO/scripts/deploy-server.sh" build "$NEW"
fi

[ "$MODE" = "build" ] || { echo "usage: $0 [update|--force|build <commit>]"; exit 2; }
NEW=$2
if [ "${DEPLOY_LOCK_HELD:-}" != 1 ]; then
  exec 9>"$STATE/update.lock"
  # A manual build while a deploy runs: say so, and fail, rather than exit 0 with nothing built (review P58).
  flock -n 9 || { echo "deploy-server.sh: another deploy holds $STATE/update.lock; ${NEW:0:7} was not built. Try again when it is done." >&2; exit 75; }
fi
cd "$REPO"

npm ci --ignore-scripts --no-audit --no-fund --loglevel=error   # no dependency install scripts (esbuild works without its own)
npm run -s docs:build

REL="$WWW/releases/$(date -u +%Y%m%d%H%M%S)-${NEW:0:7}"
mkdir -p "$REL"
cp -R docs/*.js docs/docs.css docs/assets docs/vendor "$REL/"   # assets/: placeholder logo used in the examples
[ -d docs/flutter ] && cp -R docs/flutter "$REL/flutter"   # Flutter web demo (built locally, committed)
cp docs/dev.html "$REL/index.html"     # full HTML document (docs/index.html is page content only)
cp docs/vendor/llms.txt "$REL/llms.txt"   # map of the docs for coding agents (/commmerceui/llms.txt), written by build-docs
cp docs/vendor/llms-full.txt "$REL/llms-full.txt"   # the docs as one text file (/commmerceui/llms-full.txt)
# Point the page at this release's own folder (/_v/<release>/), which nginx serves as immutable,
# so browsers never mix a new page with cached scripts from an older release.
V="_v/$(basename "$REL")"
sed -i -e "s#src=\"app.js\"#src=\"$V/app.js\"#" -e "s#href=\"docs.css\"#href=\"$V/docs.css\"#" \
  -e "s#src=\"vendor/commmerce-ui.js\"#src=\"$V/vendor/commmerce-ui.js\"#" -e "s#href=\"vendor/tokens.css\"#href=\"$V/vendor/tokens.css\"#" \
  -e "s#href=\"vendor/fonts.css\"#href=\"$V/vendor/fonts.css\"#" "$REL/index.html"
grep -q "$V/app.js" "$REL/index.html" || { echo "versioning failed, not publishing"; rm -rf "$REL"; exit 1; }
echo "$NEW" > "$REL/.commit"

# Versioned hosted build: /commmerceui/v/<version>/ (also still served at /blog/commmerceui/v/) is immutable once published. Never overwrite it:
# if the version was not raised, keep the published files and say so.
VER=$(node -p "require('./packages/ui/package.json').version")
VDIR="$WWW/v/$VER"
if [ -d "$VDIR" ]; then
  echo "[$(date -u +%FT%TZ)] v$VER already published; left unchanged (raise the version to publish changes)"
else
  # Left by a failed run: cp -R into it would nest chunks/chunks. It may already be read-only (see below).
  if [ -d "$VDIR.tmp" ]; then chmod -R u+w "$VDIR.tmp"; rm -rf "$VDIR.tmp"; fi
  mkdir -p "$VDIR.tmp"
  cp packages/tokens/dist/tokens.css packages/tokens/dist/fonts.css packages/tokens/dist/tokens.json packages/ui/dist/cdn.js packages/ui/dist/commmerce-ui.js packages/ui/dist/custom-elements.json \
    packages/app-bridge/dist/app-bridge.js THIRD_PARTY_NOTICES.txt "$VDIR.tmp/"
  cp -R packages/ui/dist/chunks "$VDIR.tmp/chunks"   # the loader's files (commmerce-ui.js imports them relative to itself)
  cp LICENSE.md "$VDIR.tmp/LICENSE.txt"   # licence travels with the hosted files; .txt so browsers show it
  cp -R packages/tokens/dist/fonts "$VDIR.tmp/fonts"   # self-hosted Poppins; fonts.css loads fonts/*.woff2 relative to itself
  echo "$NEW" > "$VDIR.tmp/.commit"
  # Read-only before it is published (review P58: a run killed between the move and the chmod left it writable), so
  # nothing this script (or a mistake) does later can change it. The rename needs no write access to the folder.
  chmod -R a-w "$VDIR.tmp"
  mv "$VDIR.tmp" "$VDIR"
  echo "[$(date -u +%FT%TZ)] published v$VER -> $VDIR"
fi

ln -sfn "$REL" "$WWW/current.tmp" && mv -Tf "$WWW/current.tmp" "$WWW/current"
ls -1dt "$WWW"/releases/* | tail -n +$((KEEP + 1)) | xargs -r rm -rf
echo "[$(date -u +%FT%TZ)] live: ${NEW:0:7} -> $REL"
