# Changelog

Alle nennenswerten Änderungen an der Web-App. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [SemVer](https://semver.org/lang/de/).

Die Versionsnummer folgt dem Funktionsstand der iOS-App, weil `minApp` in den Inhalten für beide gilt: Web 0.4.0 stellt dasselbe dar wie iOS 0.4.0. Reine Web-Korrekturen erhöhen die Patch-Version. Inhalte haben eigene Versionen und stehen nicht hier.

## [Unveröffentlicht]

## [0.4.0] – 2026-11-29

Erste Webversion, Port der iOS-App 0.4.0.

### Hinzugefügt
- Tabs Heute (Git-Graph), Kurse (Lernpfade, Abschnitte, Lektions-Schiene), Gedächtnis (Aktivität, Vergessenskurve, Stufen) und Einstellungen.
- Sessions mit allen Schritttypen: Einstufungsfrage, Angebot aus der Kurs-Einstufung, Karten suchen (gemischt und sortiert), Verdoppeln, Benennen, Netzplan, Vorhersage, Abfrage (Auswahl und Lückensatz), Kurs-Einstufung.
- Scheduler und Regeln wie in iOS: R = 0,9^(t/S), nur der erste Versuch zählt, Wiederholung in anderer Variante, eine Lektion pro Tag, Streak und Tagesziel.
- Inhalte im Format 2 aus mehreren Quellen mit Add-ons, Problemprüfung und `minApp`.
- Lernstand als Event-Log im Browser, Export und Import als JSON-Datei.
- Debug: Tag vorspulen, Zurücksetzen.
- Hell und dunkel nach System, IBM Plex, Tabbar unten auf dem Handy, zentrierte Spalte auf dem Desktop.
- `tools/sync-content.sh` für private Quellen, `tools/deploy-homeserver.sh` für den Homeserver (nginx im Docker-Container hinter Caddy).
- CI: Typecheck, Tests und Build mit dem Beispielpaket.

### Anders als in iOS
- Start ohne Beispieldaten: 0 XP, kein Streak, keine fertigen Abschnitte.
- Kein Inhalts-Download und kein iCloud-Sync.
