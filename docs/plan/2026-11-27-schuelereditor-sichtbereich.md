# Sichtbarer Schreibbereich für Schülerantworten

Als Schüler möchte ich meine Antwort auch bei geöffneter Bildschirmtastatur schreiben und frühere Absätze lesen können. Dabei soll die Schreibzeile beim Tippen sichtbar sein und die Leseposition beim Schwenken erhalten bleiben.

## Ursache und Zuständigkeit

Die Aufgabenansicht begrenzt die rechte Scrollspalte anhand des Layoutfensters. Auf dem iPad kann die Tastatur den tatsächlich sichtbaren Ausschnitt verkleinern, während die Spalte und die innere Scrollfläche des Editors weiterhin mehr Platz beanspruchen. Zusätzlich kann die Werkzeugleiste bei schmaler Antwortspalte umbrechen. Der Commit, der das Problem ursprünglich ausgelöst hat, ist unbekannt.

Der Viewport-Helfer misst die Antwortbreite sowie Ober- und Unterkante des sichtbaren Ausschnitts. Er berücksichtigt die Kopfzeile und die Bearbeitungsspalte. Svelte verwaltet den Zustand und den Fokus der Werkzeugleiste. Erst nach deren Rendern misst der Helfer die verfügbare Schreibhöhe. Zum Nachführen verwendet er die Schreibzeile aus ProseMirror oder das Rechteck des fokussierten Eingabefelds. Er korrigiert den Scrollversatz von innen nach außen im Editor, in der Spalte und bei Bedarf auf der Seite. Die Änderung betrifft ausschließlich Darstellung und Bedienung.

## Verhaltensvertrag und Tests

| Gegeben | Wenn | Dann | Automatisierter Nachweis |
| --- | --- | --- | --- |
| Die Schreibzeile liegt am unteren sichtbaren Rand. | Die Tastatur verkleinert den Ausschnitt oder der Spaltentrenner löst einen Textumbruch aus. | Die zuvor sichtbare Zeile bleibt nach dem Rendern im Bild, auch vor der nächsten Eingabe. | Vitest-Geometrie, Playwright-Akzeptanz und Detailfall mit Tabellenwerkzeugen |
| Ein Schüler liest einen früheren Absatz. | Die Browserleiste ändert die Höhe, der Schüler verschiebt die Spalte oder lässt Shift los. | Die Leseposition bleibt erhalten. Bei der nächsten Eingabe wird die Schreibmarke wieder sichtbar. | Geometrietests und authentifizierter Browserablauf |
| Der Ausschnitt ist bei 300 px sichtbarer Höhe um 100 px nach unten verschoben. Die Kopfzeile ist 80 px hoch. | Der Schüler schwenkt zur Oberkante und zurück. | Die verfügbare Schreibhöhe wechselt von 292 auf 212 und zurück auf 292 px. Die Scrollposition bleibt erhalten. | Geometrietest mit beiden Schwenkrichtungen sowie Prüfung der tatsächlichen Schreibfläche im Browser |
| Die Link-Adresse hat Fokus. | Die Tastatur öffnet sich und die Werkzeugleiste wird kompakt. | Das Feld bleibt sichtbar und fokussiert. Die URL lässt sich übernehmen. | Playwright-Akzeptanz |
| Der Schalter „Formatierung“ hat Fokus. | Die breite Werkzeugleiste erscheint. | „Absatzformat“ übernimmt den Fokus. | Playwright-Akzeptanz |

## Abnahme

Die Vitest-Datei heißt `learner-editor-viewport.test.ts`. Die Playwright-Spec `learner-editor-viewport.spec.ts` prüft am lokalen Stack den authentifizierten Schülerablauf einschließlich erneutem Öffnen des Entwurfs. Sie verwendet Querformat, Hochformat und ein schmales Telefonfenster. Die Tastaturkante ist im Test unabhängig von der Fenstergröße steuerbar.

Vor dem Commit die lokale CA prüfen, den Tabellenfall mit `make test-feature-detail FEATURE=learner-editor-viewport` ausführen und das vollständige Gate mit `make verify-feature FEATURE=learner-editor-viewport` abnehmen. Auf einem physischen iPad in Safari eine lange Antwort mit angedockter Tastatur in beiden Ausrichtungen bearbeiten, zurücklesen, weiterschreiben und die Link-Adresse öffnen. Frei schwebende Tastatur, Touch-Auswahl und Bedienungshilfen-Zoom ergänzen die Geräteprüfung.
