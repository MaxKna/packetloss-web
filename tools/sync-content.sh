#!/bin/sh
# Kopiert private Inhalte in den Build-Ordner der Web-App (public/content/<quelle>, nicht eingecheckt)
# und schreibt public/content/sources.json.
#
#   tools/sync-content.sh            alle Quellen aus content-sources/*/content
#   tools/sync-content.sh --clean    nur das Beispielpaket behalten
#
# Einrichten: die Inhalts-Repos nach content-sources/ klonen, etwa
#   git clone <repo> content-sources/core
# Die Kennung der Quelle steht in ihrer manifest.json.
set -eu
cd "$(dirname "$0")/.."
DEST=public/content
case "${1:-}" in
  ""|--clean) ;;
  *) echo "Aufruf: tools/sync-content.sh [--clean]" >&2; exit 2 ;;
esac

# Erst alles in build/ sammeln und prüfen, dann per mv tauschen. Bricht der Tausch ab, kommt der alte Stand zurück.
mkdir -p build "$DEST"
TMP=$(mktemp -d build/sync-content.XXXXXX)
PHASE=0   # 0 nichts getauscht, 1 alter Stand wird ausgelagert, 2 neuer Stand wird eingesetzt
cleanup() {
  RC=$?
  trap '' HUP INT TERM
  set +e
  BAD=
  if [ "$PHASE" = 2 ]; then
    for d in "$DEST"/*; do
      [ -d "$d" ] || [ -L "$d" ] || continue
      [ "$(basename "$d")" != sample ] || continue
      if [ -L "$d" ]; then rm "$d"; else rm -rf "$d"; fi || BAD=1
    done
  fi
  if [ "$PHASE" != 0 ]; then
    for d in "$TMP/old"/*; do
      [ -e "$d" ] || [ -L "$d" ] || continue
      mv "$d" "$DEST/" || BAD=1
    done
    if [ -n "$BAD" ]; then echo "Alter Stand nicht vollständig zurück, er liegt in $TMP/old." >&2; exit 1; fi
    echo "Tausch fehlgeschlagen, alter Stand wiederhergestellt." >&2
  fi
  rm -rf "$TMP"
  exit "$RC"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
mkdir "$TMP/new" "$TMP/old"
N=0
if [ "${1:-}" != --clean ]; then
  for m in content-sources/*/content/manifest.json; do
    [ -f "$m" ] || continue
    SRC=$(dirname "$m")
    # Kennung wie in der App prüfen; alle Pakete müssen da und lesbar sein
    ID=$(node - "$m" <<'JS'
const fs = require('fs'), path = require('path')
const file = process.argv[2]
const fail = (msg) => { console.error(msg); process.exit(1) }
let m
try { m = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { fail(`${file} ist kein JSON`) }
const i = m.id
if (typeof i !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(i) || i === 'sample') fail(`Ungültige Kennung ${JSON.stringify(i)}`)
if (!Number.isInteger(m.version)) fail(`Ungültige Version ${JSON.stringify(m.version)}`)
for (const p of m.packs ?? []) {
  const f = p.file
  // wie isPlainFile in der App, dazu nur .json (anderes wird nicht kopiert)
  if (typeof f !== 'string' || f.includes('/') || f.startsWith('.') || !f.endsWith('.json')) fail(`Ungültiger Dateiname ${JSON.stringify(f)}`)
  try { JSON.parse(fs.readFileSync(path.join(path.dirname(file), f), 'utf8')) } catch { fail(`${f} fehlt oder ist kein JSON`) }
}
console.log(i)
JS
) || { echo "$m ist nicht verwendbar, nichts geändert." >&2; exit 1; }
    [ ! -e "$TMP/new/$ID" ] || { echo "Kennung $ID doppelt ($m), nichts geändert." >&2; exit 1; }
    mkdir "$TMP/new/$ID"
    cp "$SRC"/*.json "$TMP/new/$ID/"
    N=$((N + 1)); echo "$ID v$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).version)' "$m") aus $SRC"
  done
fi

PHASE=1
for d in "$DEST"/*; do
  [ -d "$d" ] || [ -L "$d" ] || continue
  [ "$(basename "$d")" != sample ] || continue
  mv "$d" "$TMP/old/"   # verschiebt auch Symlinks selbst, nicht ihr Ziel
done
PHASE=2
for d in "$TMP/new"/*; do
  [ -d "$d" ] || continue
  mv "$d" "$DEST/"
done
PHASE=0
[ "$N" -gt 0 ] || echo "Keine private Quelle, die App zeigt das Beispielpaket."
node tools/write-sources.mjs
