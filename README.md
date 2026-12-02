# Packet Loss Web

Webversion der Lern-App **Packet Loss**, ein Port der iOS-App ([MaxKna/packetloss-app](https://github.com/MaxKna/packetloss-app)). Gleiche Inhalte, gleicher Scheduler, gleiche Regeln, im Browser auf Desktop und Handy. Gedacht zum Testen im eigenen Netz.

- Vite, TypeScript (strict), Preact. Kein Backend.
- Lernstand nur im Browser (localStorage), Sicherung als JSON-Datei.
- Inhalte im Format 2 aus einer oder mehreren Quellen, zur Laufzeit per `fetch` geladen.

## Entwicklung

```bash
npm install
npm run dev        # Entwicklungsserver, schreibt vorher public/content/sources.json
npm test           # Vitest: Scheduler, Engine, Inhalte, Session, Rauchtest der Oberfläche
npm run typecheck
npm run build      # → dist/
npm run preview    # gebaute Fassung lokal ausliefern (auch im LAN, --host)
```

Node 22 oder neuer.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/kernel/content.ts` | Inhaltsformat lesen, Quellen zusammensetzen, Add-ons einfügen, Problemprüfung (Port von `Content.swift`) |
| `src/kernel/engine.ts` | Event-Replay, Scheduler, Stufen, Streak, XP, Heute-Plan, Lektionsfreigabe (Port von `Engine.swift`) |
| `src/kernel/session.ts` | Lektion, Wiederholung, Kurs-Einstufung (Port von `SessionModel.swift`) |
| `src/kernel/steps.ts`, `subnet.ts` | Erkunden-Schritte ab 0.5.0 (`sort`, `match`, `subnet`, `trace`) und ab 0.7.0 (`fill`, `bugline`, `stepper`, `gitgraph`, `sequence`, `estimate`): was darstellbar ist, Mischen, Lösungslogik, Git-Layout, Rasten beim Schätzen; IPv4-Subnetz-Rechnung |
| `src/kernel/steps08.ts` | Erkunden-Schritte ab 0.8.0 (`buckets`, `terminal`, `packet`, `sim`): was darstellbar ist, Paket-Raster, Kürzel, Simulationswerte |
| `src/kernel/store.ts` | Ereignisse und AppState, localStorage, Sicherung |
| `src/kernel/palette.ts` | Farben hell/dunkel aus `Theme.swift` |
| `src/ui/` | Tabs Heute, Kurse, Gedächtnis, Einstellungen, Session, Netzplan (`Topology.tsx`, auch für `trace`), neue Schritte (`Steps.tsx`, `CodeSteps.tsx`, `GitGraph.tsx`, `Steps08.tsx`), Geräte-Piktogramme, Illustrationen; `router.ts` hält Tab, Pfad und Session im Browser-Verlauf (Hash) |
| `public/content/` | Inhalte, die mit ausgeliefert werden. Eingecheckt ist nur `sample/`. |
| `deploy/` | Dockerfile, nginx-Konfiguration und Server-Compose |
| `tools/` | Inhalte synchronisieren, `sources.json` schreiben, Deploy |

### Scheduler

Wie in der iOS-App:

- R = 0,9^(t/S). Ein Atom ist fällig ab t ≥ round(S).
- Richtig: S × 2,5. Falsch: S × 0,3, mindestens 1.
- Neue Atome: richtig S = 2, nach „Entdecken überspringen“ S = 5 (Überspringen gibt es nur ab Fortgeschritten, nicht in Basic-Abschnitten), falsch S = 1.
- Einstufung „bekannt“: S = 7, das entspricht Stufe 3.
- Bewertet wird nur der erste Versuch. Falsche Antworten kommen in derselben Session in einer anderen Variante wieder.
- Keine Tagessperre für Lektionen, stattdessen ein **Tagesbudget für neue Atome** (Standard 12, einstellbar 6/12/20/30 unter Einstellungen → Lernen, pro Gerät in `packetloss.prefs`). „Neu heute“ zählt verschiedene Atome, deren erstes `grade`-Ereignis auf heute fällt; `known` und `seed` zählen nicht. Würde eine ungelernte Lektion das Budget überschreiten (und heute ist schon etwas Neues gelernt), erscheint der Hinweis „Für heute hast du genug Neues“ mit „Trotzdem weiter“, „Wiederholen“ (wenn fällig) und „Später“. Gelernte Lektionen lassen sich jederzeit ohne Hinweis üben.
- **Demo-Modus** (Einstellungen → Lernen, pro Gerät): kein Budget, nie ein Hinweis. Scheduler, Bewertung und Streak bleiben gleich.
- Der Streak zählt, sobald keine Wiederholung mehr fällig ist.

### Lernstand

- `packetloss.events`: Event-Log (`grade`, `known`, `lesson`), wird nur angehängt. Der Lernstand pro Atom wird beim Start daraus berechnet.
- `packetloss.state`: Einstellungen und Tageszähler (XP, Streak, Sprachen, Startseite, laufende Abschnitte).
- `packetloss.addons`: eingeschaltete Add-ons dieses Browsers.
- `packetloss.prefs`: Tagesbudget und Demo-Modus dieses Browsers (nicht in der Sicherung).
- Einstellungen → Sicherung: Export als `packetloss-sicherung-<datum>.json`, Import ersetzt den Lernstand.
- Einstellungen → Debug: „Tag vorspulen“ und „Zurücksetzen“. Im Demo-Modus zusätzlich das Käfer-Menü oben rechts (am Desktop unten in der Seitenleiste) und „Tag vorspulen“ auf der Startseite.

## Inhalte

- Die App liest `content/sources.json` (`{"sources": ["core", …]}`) und je Quelle `content/<quelle>/manifest.json` mit ihren Paketen.
- Schritttypen: `check`, `explore.cardSearch`, `explore.doubling`, `predict`, `name`, `topology`, `quiz` und ab 0.5.0 die Erkunden-Schritte `sort` (Reihenfolge), `match` (zuordnen), `subnet` (Subnetz-Rechner) und `trace` (Paketweg im Netzplan). Sie werden nicht bewertet, Weiter ist erst nach dem Lösen aktiv, ab Fortgeschritten fallen sie beim Überspringen weg. Format: `docs/inhaltsformat.md` im App-Repo. Unbekannte oder nicht darstellbare Schritte werden übersprungen.
- `sources.json` schreibt `tools/write-sources.mjs` aus den Ordnern in `public/content/`. `npm run dev` und `npm run build` rufen es auf.
- Zusammensetzen wie in der iOS-App: Quellen mit Lernpfaden zuerst, das Beispielpaket nur, wenn sonst keine Lernpfade da sind. Passt eine Quelle nicht (doppelte IDs, fehlende Abschnitte oder Atome, Abschnitt ohne Pfad, `minApp` zu neu), fällt sie als Ganzes weg; die Einstellungen nennen den Grund.
- `minApp` wird gegen die Version in `package.json` geprüft.
- Kein Download- oder Update-Mechanismus: neue Inhalte kommen mit dem nächsten Deploy.

### Private Quellen

Eingecheckt ist nur `public/content/sample`. Private Quellen liegen in `content-sources/` (von Git ausgenommen):

```bash
git clone git@github.com:MaxKna/packetloss-content.git content-sources/core
git clone git@github.com:MaxKna/packetloss-addon-radiologie.git content-sources/radiologie
tools/sync-content.sh          # kopiert content-sources/*/content nach public/content/<id>, schreibt sources.json
tools/sync-content.sh --clean  # nur noch das Beispielpaket
```

Das Skript prüft Kennung, Version und Paketdateien wie das Gegenstück im App-Repo und tauscht erst, wenn alles passt. Die gesyncten Ordner unter `public/content/` sind ebenfalls von Git ausgenommen. Mit privaten Inhalten in `public/content` prüft `npm test` zusätzlich, dass alle Quellen ohne Ablehnung laden und jede Lektion durchspielbar ist.

## Deploy auf den Homeserver

Der Deploy-Stand enthält die privaten Inhalte. Er geht nur an den Homeserver, nie nach GitHub.

```bash
tools/deploy-homeserver.sh --dry-run   # Inhalte syncen, testen, bauen, Deploy-Stand anzeigen
tools/deploy-homeserver.sh             # dasselbe, dann Commit auf den lokalen Branch deploy und Push
```

Das Skript legt `dist/`, `Dockerfile`, `nginx.conf` und `docker-compose.yml` in einem temporären Ordner zusammen, committet ihn auf den lokalen Branch `deploy` (ohne Index und Arbeitsverzeichnis anzufassen) und pusht mit `git push homeserver <commit>:master`. Der Hook auf der Docker-VM checkt nach `/opt/docker/packetloss` aus und führt `docker compose up -d --build` aus.

- **Den Branch `deploy` nie nach `origin` pushen** (auch kein `git push --all`): Er enthält die privaten Inhalte.
- nginx liefert `index.html` und `content/` mit `no-cache` aus, `assets/` (Dateinamen mit Hash) ein Jahr lang `immutable`. Unbekannte Pfade bekommen `index.html`.
- Der Container `packetloss-web` hängt am externen Netz `caddy`, ohne veröffentlichte Ports. Caddy spricht ihn als `packetloss-web:80` an.
- `deploy/docker-compose.yml` ist die Server-Compose. Nicht für lokale Tests umbauen, der Hook übernimmt sie.

### Einmalig einrichten

Auf der Docker-VM (10.10.40.30), als `max`:

1. Bare-Repo mit Hook anlegen und Caddy-Site eintragen: `bash packetloss-web-setup.sh` (liegt in `N:\Homelab\Skripte`). Das Skript legt `/opt/docker/packetloss.git` mit `post-receive`-Hook (Checkout, `git clean`, `docker compose up -d --build`, `docker image prune -f`) an und ruft `caddy-add-site.sh packetloss packetloss-web:80` auf. Von Hand ginge es so:
   ```bash
   git init --bare -b master /opt/docker/packetloss.git
   mkdir -p /opt/docker/packetloss
   # hooks/post-receive nach Vorlage /opt/docker/secrethitler.git/hooks/post-receive, chmod +x
   bash caddy-add-site.sh packetloss packetloss-web:80
   ```
2. In UniFi den DNS-Eintrag `packetloss.maxknappe.com → 10.10.40.30` anlegen.
3. In Uptime Kuma einen HTTP-Monitor auf `https://packetloss.maxknappe.com/` anlegen (optional zusätzlich `…/content/sources.json`).

In diesem Repo, einmalig:

```bash
git remote add homeserver homeserver-deploy:/opt/docker/packetloss.git
```

Bis zum ersten Deploy liefert Caddy 502. Danach: `tools/deploy-homeserver.sh`.

## Bewusste Abweichungen von der iOS-App

- **Startzustand:** keine Beispieldaten. iOS startet mit 340 XP, Streak 4, „Hash Maps“ und „HTTP“ als fertig und vorbelegten Erinnerungen; die Webversion startet bei 0 ohne Abschnitte. Zurücksetzen führt wieder dorthin.
- **Speicher:** localStorage statt SwiftData/CloudKit, kein Sync zwischen Geräten. Dafür Export und Import als Datei. Änderungen in einem zweiten Tab desselben Browsers werden übernommen.
- **Inhalte:** kein Download, keine Signaturprüfung, keine Update-Anzeige; Inhalte kommen mit dem Deploy. Logos aus dem Asset-Katalog gibt es nicht, Add-ons zeigen ihren Schriftzug.
- **Kurs-Einstufung:** die Ergebnisseite nennt den eingestuften Abschnitt (iOS bezieht sie fest auf O-Klassen).
- **Bedienung:** keine Haptik. Ab 900 px Breite Seitenleiste statt Tabbar und mehrspaltige Tabs. In der Session wählen 1–9 eine Antwort, Enter prüft bzw. geht weiter, Escape verlässt sie (mit Rückfrage, solange sie läuft). `sort`: ↑/↓ verschiebt den gewählten Eintrag, zusätzlich Ziehen mit der Maus; `match`: Tab und Enter; `subnet`: ←/→ ändert das Präfix; `trace`: Enter ist „Nächster Schritt“. Tab, Pfad, Abschnitt und Session stehen im Hash, Browser-Zurück navigiert innerhalb der App. SF Symbols sind durch eigene SVG-Symbole ersetzt, die Vergessenskurve ist ein SVG statt Swift Charts.
- **Karten-Spiel:** verlangt ein Schritt mehr verschiedene Zahlen, als der Bereich hergibt, nimmt die Webversion so viele wie möglich (iOS hinge in einer Endlosschleife).

## Versionen

Die Web-App nutzt dieselbe Versionsreihe wie die iOS-App, weil `minApp` in den Inhalten gegen sie geprüft wird: 0.5.0 kann alles darstellen, was die iOS-App 0.5.0 darstellt. Reine Web-Korrekturen erhöhen die Patch-Version. Änderungen stehen in [CHANGELOG.md](CHANGELOG.md).

## Schrift

IBM Plex Sans und IBM Plex Mono (`src/fonts/`), Lizenz SIL Open Font License 1.1, siehe `public/fonts/OFL.txt`.
