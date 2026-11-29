# Changelog

Alle nennenswerten Änderungen an der Web-App. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [SemVer](https://semver.org/lang/de/).

Die Versionsnummer folgt dem Funktionsstand der iOS-App, weil `minApp` in den Inhalten für beide gilt: Web 0.4.0 stellt dasselbe dar wie iOS 0.4.0. Reine Web-Korrekturen erhöhen die Patch-Version. Inhalte haben eigene Versionen und stehen nicht hier.

## [Unveröffentlicht]

## [0.4.2] – 2026-11-29

Web-Patch: Tagesbudget statt Tagessperre. `minApp` 0.4.0 wird weiter erfüllt.

### Geändert
- „Eine Lektion pro Abschnitt und Tag“ entfällt. Lektionen sind nicht mehr bis morgen gesperrt; zu bleiben nur Lektionen ohne Inhalt.
- Stattdessen ein Tagesbudget für neue Atome (Standard 12, wählbar 6, 12, 20, 30 unter Einstellungen → Lernen, pro Browser gespeichert). Neu heute zählt Atome, deren erstes `grade`-Ereignis auf heute fällt; Einstufung (`known`) zählt nicht.
- Überschreitet eine ungelernte Lektion das Budget, erscheint der Hinweis „Für heute hast du genug Neues“ mit „Trotzdem weiter“, „Wiederholen“ (wenn fällig) und „Später“. Gelernte Lektionen üben ohne Hinweis.
- Heute: die nächste Lektion ist immer antippbar, über dem Budget mit der Notiz „tagesbudget erreicht“ statt „ab morgen frei“. Anzeige „neu heute n/budget“ (Handy in der Fußzeile, Desktop in der Seitenspalte).

### Hinzugefügt
- Demo-Modus (Einstellungen → Lernen): unbegrenzt neue Lektionen, zum Ausprobieren und Vorführen. Kein Hinweis, keine Notiz; sonst unverändert.

## [0.4.1] – 2026-11-29

Web-Patch: Desktop-Layout. Inhalte und Regeln unverändert, `minApp` 0.4.0 wird weiter erfüllt.

### Geändert
- Ab 900 px Breite feste Seitenleiste links (Wortmarke, Tabs mit Symbolen, Streak, Tagesziel, Debug) statt Tabbar unten. Darunter bleibt die Handy-Ansicht wie bisher.
- Inhalt bis ca. 1180 px breit und mehrspaltig: Heute mit Seitenspalte (Tagesziel, Woche, nächste Wiederholungen), Kurse mit Lernpfad-Kacheln im Raster (2–3 Spalten) und Details neben der Abschnitts- bzw. Lektionsliste, Gedächtnis mit Aktivität und Vergessenskurve nebeneinander, Einstellungen zweispaltig.
- Session als zentrierte Lernfläche (ca. 780 px); der Netzplan wird größer und zeigt das Info-Panel daneben.
- Hover-Zustände und Zeiger für alles Klickbare, sichtbare Fokusrahmen.
- „Entdecken überspringen“ gibt es nur noch ab Fortgeschritten. In Basic-Abschnitten bieten weder die richtig beantwortete Einstufungsfrage noch das Angebot aus der Kurs-Einstufung „Überspringen“ bzw. „Zu den Abfragen“ an; es gibt nur „Weiter“, und alle Schritte laufen.

### Hinzugefügt
- Tastatur in der Session: 1–9 wählt eine Antwort (Ziffern an den Optionen), Enter prüft bzw. geht weiter, Esc verlässt die Session.
- Rückfrage beim Verlassen einer laufenden Session (Esc, Schließen, Browser-Zurück); am Ende ohne Rückfrage.
- Browser-Verlauf: Tab, Lernpfad, Abschnitt und Session stehen im Hash (`#/kurse/pfad/<id>/abschnitt/<id>`), Zurück und Vor navigieren innerhalb der App, Links lassen sich direkt öffnen.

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
