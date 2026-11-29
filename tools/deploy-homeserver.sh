#!/bin/sh
# Baut die Web-App mit den privaten Inhalten aus content-sources/ und schiebt den Deploy-Stand
# an den Homeserver (Remote `homeserver`, Branch master). Der Hook dort checkt nach
# /opt/docker/packetloss aus und führt `docker compose up -d --build` aus.
#
#   tools/deploy-homeserver.sh             synchronisieren, testen, bauen, committen, pushen
#   tools/deploy-homeserver.sh --dry-run   nur bauen und den Deploy-Stand zeigen
#
# Der Deploy-Stand (dist/ mit Inhalten, Dockerfile, nginx.conf, docker-compose.yml) wird als Commit
# auf dem lokalen Branch `deploy` abgelegt, getrennt von main. Er enthält private Inhalte:
# den Branch nie nach GitHub (origin) pushen.
set -eu
cd "$(dirname "$0")/.."

DRY=
case "${1:-}" in
  "") ;;
  --dry-run|-n) DRY=1 ;;
  -h|--help) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
  *) echo "Aufruf: tools/deploy-homeserver.sh [--dry-run]" >&2; exit 2 ;;
esac

REMOTE=${DEPLOY_REMOTE:-homeserver}   # DEPLOY_REMOTE nur zum Testen
BRANCH=deploy
if [ -z "$DRY" ] && ! git remote get-url "$REMOTE" >/dev/null 2>&1; then
  echo "Remote '$REMOTE' fehlt. Einmalig anlegen:" >&2
  echo "  git remote add homeserver homeserver-deploy:/opt/docker/packetloss.git" >&2
  exit 1
fi

SRC=$(git rev-parse --short HEAD 2>/dev/null || echo ohne-commit)
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Hinweis: Arbeitsverzeichnis hat nicht committete Änderungen, sie gehen mit in den Build." >&2
  SRC="$SRC-dirty"
fi

echo "== Inhalte synchronisieren"
tools/sync-content.sh
ls content-sources/*/content/manifest.json >/dev/null 2>&1 || echo "Hinweis: keine privaten Quellen in content-sources/, es geht nur das Beispielpaket raus." >&2

echo "== Testen und bauen"
npm test --silent
npm run build --silent

TMP=$(mktemp -d "${TMPDIR:-/tmp}/packetloss-deploy.XXXXXX")
IDX="$TMP.index"
trap 'rm -rf "$TMP" "$IDX"' EXIT
cp -R dist "$TMP/dist"
cp deploy/Dockerfile deploy/docker-compose.yml deploy/nginx.conf "$TMP/"

echo "== Deploy-Stand"
(cd "$TMP" && find . -type f | sed 's|^\./||' | sort | awk '{print "  " $0}')
echo "  Größe: $(du -sh "$TMP" | cut -f1)"
echo "  Quellen: $(cat dist/content/sources.json | tr -d ' \n')"

if [ -n "$DRY" ]; then
  echo "Dry-Run: nichts committet, nichts gepusht."
  exit 0
fi

# Commit aus dem temporären Ordner, ohne Index und Arbeitsverzeichnis des Repos anzufassen
GIT_INDEX_FILE="$IDX" GIT_WORK_TREE="$TMP" git add -A .
TREE=$(GIT_INDEX_FILE="$IDX" GIT_WORK_TREE="$TMP" git write-tree)
PARENT=$(git rev-parse -q --verify "refs/heads/$BRANCH" || true)
if [ -n "$PARENT" ] && [ "$(git rev-parse "$PARENT^{tree}")" = "$TREE" ]; then
  echo "Deploy-Stand unverändert gegenüber $BRANCH ($(git rev-parse --short "$PARENT")), pushe ihn erneut."
  COMMIT=$PARENT
else
  VERSION=$(node -p 'require("./package.json").version')
  COMMIT=$(git commit-tree "$TREE" ${PARENT:+-p "$PARENT"} -m "deploy: packetloss-web $VERSION ($SRC)")
  git update-ref "refs/heads/$BRANCH" "$COMMIT" ${PARENT:+"$PARENT"}
  [ -z "$PARENT" ] || git --no-pager diff --stat "$PARENT" "$COMMIT" | tail -n 1
fi

echo "== Push an $REMOTE (master)"
git push "$REMOTE" "$COMMIT:refs/heads/master"
echo "Fertig: $(git rev-parse --short "$COMMIT") auf $REMOTE/master."
