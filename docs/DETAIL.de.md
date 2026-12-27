# Schnellphrasen

## Was es tut

Fügt neben dem Eingabefeld eine Zeile mit Phrasen-Schaltflächen hinzu (`继续`, `提交`, `推送`, `发版` …).

- **Beschriftung**: die Schaltfläche zeigt nur den kurzen Namen der Phrase.
- **Text**: ein Klick sendet den vollständigen Text der Phrase direkt ab.
- Beides wird getrennt bearbeitet, sodass die Schaltfläche kurz bleiben kann, während die gesendete Nachricht ein vollständiger Satz ist.

**Das Klickverhalten ist konfigurierbar** (Standard: direkt senden):

- **Direkt senden (Standard)**: bei leerem Eingabefeld und ohne Anhänge genügt ein Klick, um die Phrase zu senden.
- **Eingabefeld füllen**: der Text wird nur in den Entwurf geschrieben; ob gesendet wird, entscheidest du.

In beiden Modi gilt: Ist im Eingabefeld **bereits Text, den du gerade schreibst, oder sind Anhänge vorhanden**, wird dieser durch den Klick nicht überschrieben — die Phrase wird an der Cursorposition eingefügt.

## Wo die Zeile sitzt

Die Position der Phrasenzeile kann jederzeit auf der Einstellungsseite geändert werden; die Änderung wirkt sofort:

| Position | Slot | Hinweise |
| --- | --- | --- |
| Unter dem Eingabefeld (Standard) | `conversation.composer.dock` | Eine Zeile, die mit dem Host-Dock unter der Eingabekarte angeordnet wird; am geräumigsten, gut für viele Phrasen. |
| Über dem Eingabefeld | `conversation.input.dock` | Eine vollständige Zeile über der Eingabekarte. Breite und Zentrierung folgen der Dock-Karten-Geometrie des Hosts (`--dsh-composer-card-max-width` / `--dsh-composer-side-clearance` / `--dsh-composer-dock-inset`) und fluchten mit den inneren Kanten der Karte; die Zeile steht außerdem über der Warteschlange und dem Aufgabenbereich, damit diese nicht von der Karte getrennt werden. |
| Rechts neben der Werkzeugzeile | `conversation.input.right` | Innerhalb der Werkzeugzeile des Eingabefelds (`+`, Berechtigungen, Modellauswahl), damit die Schaltflächen nah am Cursor liegen; der Platz ist knapp, und wie mit Überlauf umgegangen wird, entscheidet „Überlauf". |

Alle drei Zeilen sind registriert, aber nur die ausgewählte wird gerendert — der Wechsel ist ein Neuzeichnen, kein Neuladen der Seite.

## Einklappen und Verbergen

Die Phrasenzeile soll beim Schreiben nicht im Weg sein: Sie kann bei Bedarf eingeklappt werden, und ihre dauerhafte Form ist eine Einstellung:

- **Manuell einklappen**: Klicke auf `收起 ▾` am Ende der Zeile; die ganze Zeile schrumpft zu einer kleinen Pille `▸ 快捷短语`. Klicke auf die Pille, um sie vorübergehend auszuklappen, und erneut auf „收起", um sie wieder einzuklappen.
- **Automatisch einklappen** (Standard): Ist der Schalter „Beim Tippen einklappen“ eingeschaltet, schrumpft die Zeile zur Pille, sobald Text oder Anhänge im Feld stehen, und klappt sich nach dem Leeren des Entwurfs wieder aus.
- **Sichtbar lassen**: wähle diese Option, damit die ganze Zeile dauerhaft bleibt.

Nach dem Ausklappen der Pille verhält sich ein Klick auf eine Phrase genau wie bei offener Zeile: Ist bereits Text im Eingabefeld, wird er an der Cursorposition eingefügt und der Entwurf nicht überschrieben.

Die Einstellung **Phrasenzeile anzeigen** im Register „Anzeige & Verhalten“ ist eine Gruppe segmentierter Optionen mit vier Zuständen:

- **Ganze Zeile anzeigen**: Die Zeile bleibt dauerhaft, und „收起" am Zeilenende kann sie weiterhin vorübergehend einklappen;
- **Schaltflächengruppe**: Die Phrasen werden zu einem durchgehenden Segment-Steuerelement ohne Zwischenabstand zusammengefasst; jede bleibt einzeln klickbar. Die Schaltfläche „收起" und der Verwaltungszugang (Zahnrad) liegen im selben Segment; die Breitenanpassung entscheidet, ob sie erscheinen (zuerst entfällt „收起“, dann der Verwaltungszugang), und der Verwaltungszugang folgt außerdem dem Schalter „Verwaltungszugang anzeigen“;
- **Zur Pille einklappen**: Nur eine kleine Pille bleibt neben dem Eingabefeld; ein Klick darauf klappt sie aus;
- **Vollständig verbergen**: Die Zeile verschwindet vollständig aus der Oberfläche, **ohne dass auch nur die Pille bleibt** — es wird nichts angezeigt.
  - Der einzige Weg zurück führt zu **Einstellungen → Schnellphrasen**, wo eine andere Option unter „Phrasenzeile anzeigen" gewählt wird (bei „Vollständig verbergen" steht daneben „整排已隐藏").
  - Die Rückkehr zu „Ganze Zeile anzeigen" löscht zugleich den Einklappzustand und stellt die ganze Zeile direkt wieder her.

Die Schaltfläche `收起 ▾` am Zeilenende entspricht der Wahl von „Zur Pille einklappen". Die vier segmentierten Optionen werden aus vier Formen zusammengesetzt: `rowModeOf(hidden, collapsed, style)` leitet ihn ab — `hidden → 'hidden'`, `collapsed → 'pill'`, `style === 'group' → 'group'`, sonst `'full'`. Beim Umschalten werden drei Schlüssel geschrieben: „Schaltflächengruppe" setzt `rowstyle='group'` und löscht `hidden` / `collapsed`, „Ganze Zeile anzeigen" löscht `hidden` und `collapsed` und setzt `rowstyle='row'`, „Zur Pille einklappen" schreibt `collapsed='1'`, `hidden='0'`, `rowstyle='row'`, „Vollständig verbergen" schreibt nur `hidden='1'` und behält `rowstyle` und `collapsed`; beim erneuten Anzeigen entscheidet die `hidden`-Priorität in `rowModeOf`. `hidden` und `collapsed` bleiben die gemeinsame Wahrheit für ältere Versionen, die Schaltfläche „收起" und das automatische Einklappen.

> **Hinweis**: `dsh.quick-phrases.rowstyle.v1` ist neu und speichert ausschließlich die ausdrückliche Wahl „Schaltflächengruppe"; damit geraten alte Daten, mehrere Fenster und manuelle Eingriffe in `localStorage` nicht in Konflikt.

### Automatisches Ausblenden auf schmalen Bildschirmen

Wird das Fenster schmaler, gibt die Zeile ihre Elemente **nacheinander entsprechend der tatsächlich verfügbaren Breite** auf:

- der Standard „Abschneiden" braucht keine zusätzliche Einstellung und keinen festen Pixel-Schwellenwert; stelle „Überlauf" in den Einstellungen auf „Umbrechen" oder „Scrollen", um die Phrasen anders zu halten (in der Schaltflächengruppe verhält sich „Umbrechen" wie „Scrollen");
- die Berechnung nutzt die gemessene Breite, sodass kurze und lange Beschriftungen gleichermaßen korrekt abgestuft werden.

1. zuerst die Schaltfläche **收起** (am wenigsten wichtig);
2. dann der Zugang **Verwalten**;
3. dann die Phrasen **von der letzten nach vorn**, die vorderen bleiben am längsten.

Bei extrem geringer Breite **bleibt nur die erste verwendbare Phrase**; die Zeile wird nie leer, und ohne Phrasen bleiben Einklappen- und Verwalten-Zugang erreichbar. Beim Verbreitern des Fensters kommen die Elemente nach denselben Regeln zurück.

Auch wenn die Einklappen-Schaltfläche auf schmalen Bildschirmen entfällt, lässt sich die Zeile weiter einklappen:

- ein Entwurf faltet sie mit „Automatisch einklappen" zur Pille;
- oder Sie wählen „Zur Pille einklappen" unter den segmentierten Optionen „Phrasenzeile anzeigen".

Entfällt der Verwalten-Zugang, öffnet **Einstellungen → Schnellphrasen** weiterhin den Verwaltungsbereich. Die vier segmentierten Optionen, das automatische Einklappen und das Verbergen einzelner Phrasen bleiben unverändert.

Eine einzelne Phrase lässt sich im Verwaltungsbereich über den **Augen**-Schalter auf ihrer Karte verbergen: Danach erscheint ihre Schaltfläche nicht mehr in der Zeile, die Karte bleibt im Verwaltungsbereich und ist mit „已隐藏" markiert; ein weiterer Klick stellt sie wieder sichtbar. Jede Karte hat außerdem einen Schalter **Immer anzeigen** (Pin): Eine so markierte Phrase wird weder durch „Maximale Sichtbarkeitsanzahl" noch durch das Ausblenden auf schmalen Bildschirmen verborgen, und die Karte trägt die Markierung „Immer sichtbar"; Immer anzeigen und Ausblenden schließen sich gegenseitig aus — das Aktivieren des einen deaktiviert das andere.

## Phrasen verwalten

Öffne **Einstellungen → Schnellphrasen**. Ganz oben stehen zwei haftende Register: **Phrasen** (Standard) und **Anzeige & Verhalten**. Im Register Phrasen liegt das Phrasenpanel (segmentierte Register Global / Projekt, Modus des aktuellen Projekts, Phrasenliste und Wartungsleiste) mit unveränderten Funktionen und Abläufen; im Register Anzeige & Verhalten enthält der haftende Bereich die Registerleiste und die Karte **Zeilenvorschau**, darunter die kompakte Einstellungsliste. Die Fußzeile enthält nur den Hinweis zum automatischen Speichern und die Stern-Zeile.

Die elf Verhaltensoptionen stehen in kompakten einzeiligen Zeilen, gegliedert in drei Gruppen:

- **Anzeige & Form** (5): Anzeigeposition, Phrasenzeile anzeigen, Button-Dichte, Button-Inhalt und Rahmen anzeigen;
- **Interaktion & Verhalten** (2): Bei Klick auf eine Phrase und Beim Tippen einklappen;
- **Weitere Einstellungen** (4): Verwaltungszugang anzeigen, Einklapp-Button anzeigen, Maximale Sichtbarkeitsanzahl und Überlauf. Diese Gruppe startet eingeklappt und öffnet sich nicht automatisch, wenn sich Werte ändern; eingeklappt zeigt ihre Kopfzeile stets eine Zusammenfassung der aktuellen Werte (Zugang / Einklappen / Max. / Überlauf), ein Klick klappt sie auf, die Felder bleiben montiert.

Jede Zeile zeigt links die Beschriftung und einen ⓘ-Button, rechts das Steuerelement; Erklärungen sind standardmäßig eingeklappt und werden per ⓘ an Ort und Stelle aufgeklappt (immer nur eine offen, beim Registerwechsel geschlossen, per Tastatur erreichbar). Mehrzustandsoptionen bleiben segmentierte Schaltflächen (`role=group`, jede Option ein `button` mit `aria-pressed`); **Rahmen anzeigen**, **Beim Tippen einklappen**, **Verwaltungszugang anzeigen** und **Einklapp-Button anzeigen** sind Schalter (`role=switch` + `aria-checked`). Die alte Bezeichnung „Erweiterte Einstellungen“ und der Zähler „N angepasst“ erscheinen nicht mehr. Nur wenn mindestens eine Option geändert ist, erscheint oben in der Einstellungsliste „N geändert“ mit **Alle Einstellungen zurücksetzen** (Bestätigung in zwei Schritten; setzt nur die elf Optionen zurück, ohne Phrasen oder den Modus einzelner Projekte anzutasten); weicht eine einzelne Option von ihrem wirksamen Standardwert ab (Host Config, falls vorhanden; sonst integrierter Standard), zeigt ihre Zeile einen Punkt und „Zurücksetzen“, das nur diese Option zurücksetzt (bei „Phrasenzeile anzeigen“ werden auch die drei zugehörigen Schlüssel zurückgesetzt). Es bleiben elf Einstellungen; Speicherschlüssel, Werte und Standardwerte ändern sich nicht.

Die **Zeilenvorschau** haftet oben im Register „Anzeige & Verhalten“ über einem nachgebauten Eingabefeld und zeigt „Position · Form“ (bei aktuellem Projekt zusätzlich den Modus „Zusammenführen / Projekt zuerst“): alle vier Zustände (ganze Zeile, Schaltflächengruppe, Pille, vollständig ausgeblendet) werden abgebildet; Phrasen werden nach dem Modus des aktuellen Projekts genommen (Standard Zusammenführen: Projekt zuerst, global danach; Projekt zuerst: nur Projektphrasen, bei leerer Projektliste Rückfall auf globale; identische Phrasen über Ebenen hinweg werden genauso zusammengeführt) und anschließend nach „Maximal sichtbar“ gekürzt (immer sichtbare Phrasen bleiben stets erhalten). Die Kopfzeile der Vorschau enthält den Schalter **Tippen simulieren**, der einen Entwurf im Feld simuliert: ist er an, „Beim Tippen einklappen“ ebenfalls an und die Zeile nicht ausgeblendet, klappt die Vorschauzeile wie die echte Zeile zur Pille ein; Karte und Schalter tragen den Hinweis „Beispielhafte Vorschau; die echte Anordnung richtet sich nach der Feldbreite.“ Sie ist schreibgeschützt und übernimmt nicht das Ausdünnen nach Breite (das erledigt die echte Zeile neben dem Eingabefeld) — reicht der Platz nicht, bricht, scrollt oder beschneidet CSS je nach „Überlauf“.

Bei „Phrasenzeile anzeigen“ gleich „Zu einer Pille einklappen“ oder „Vollständig ausblenden“ erscheint der Hinweis oben in der Einstellungsliste des Registers „Anzeige & Verhalten“ (vor der Einstellungsleiste und -karte) und erklärt, dass einige Schaltflächen-Details wirkungslos sind, und bietet „Zurück zur vollen Zeile“ per Klick an; die haftende Vorschaukarte zeigt weiterhin nur die entsprechende Form.

> **Optimierung für kleine Bildschirme**: Auf schmalen Bildschirmen (≤560px) wird im Verwalter nur das Layout angepasst — die Feldbeschriftung steht oben, die segmentierten Optionen füllen die ganze Zeile und teilen sie gleichmäßig auf (jeweils 36px Touch-Höhe), Schalter werden vergrößert, ⓘ-Erklärungen klappen weiterhin auf Wunsch mit vollständigem Text auf, Touch-Ziele werden größer (textarea 44px), Abschnittsbuttons teilen sich eine Zeile, Ränder werden enger und langer Text umbricht an beliebiger Stelle; die Feldbeschriftungen „Anzeigename“ / „Gesendeter Text“ und der Symbol-Button auf den Phrasenkarten bleiben erhalten; **es wird kein Element entfernt und keine Funktion geändert** (ein anderer Mechanismus als das breitenbasierte Ausblenden der Zeile, siehe oben).

### Global und Projekt

Phrasen gibt es auf zwei Ebenen, **Global** und das **aktuelle Projekt**, zwischen denen die segmentierten Register oben im Phrasenpanel wechseln:

- **Global**: in allen Sitzungen sichtbar; die beiden Standardphrasen `继续` / `发版` sind global, und **Standardphrasen wiederherstellen** stellt nur diese beiden integrierten hier wieder her.
- **Projekt**: nur im aktuellen Projekt sichtbar; neben den Registern wird der Projektname angezeigt (der Workspace-Titel, sonst der Name des Verzeichnisses), und Projektphrasen werden getrennt nach Projektpfad gespeichert.
- **Projektmodus**: Im Phrasenpanel lässt sich unter „Modus des aktuellen Projekts“ „Zusammenführen“ (Standard: Projektphrasen zuerst, globale Phrasen danach) oder „Projekt zuerst“ (nur Projektphrasen; ist die Projektliste leer, Rückfall auf globale Phrasen) wählen. Die Einstellung wird pro Projektpfad gespeichert und gilt nur für das aktuelle Projekt; ist sie nicht gesetzt, ist Zusammenführen der Standard. Ist die Projektliste leer und „Projekt zuerst“ gewählt, weist das Panel darauf hin, dass ersatzweise die globalen Phrasen angezeigt werden.
- Verwalten, Hinzufügen, Löschen, Ausblenden, Immer anzeigen, Symbol sowie Ziehen / ↑ / ↓ zum Sortieren wirken nur auf die ausgewählte Ebene; **Phrasen leeren** leert nur die aktuelle Ebene, und im Projekt-Register gibt es keine Schaltfläche **Standardphrasen wiederherstellen**.
- **Kopieren / Verschieben**: Jede Phrasenkarte bietet Schaltflächen zum Kopieren und Verschieben. Kopieren fügt auf der anderen Ebene ein Duplikat mit neuer id an (die Quellphrase bleibt); Verschieben entfernt die Phrase von der Quellebene und fügt sie auf der Zielebene an. Die Zielebene ist das aktuelle Projekt oder Global; wird kein aktuelles Projekt erkannt, sind die Schaltflächen zum Kopieren / Verschieben ins Projekt deaktiviert. Kopieren / Verschieben behält Anzeigename, gesendeten Text, Symbol, Ausblenden- und Immer-sichtbar-Zustand; hat die Zielebene bereits dieselbe id, erhält die Phrase eine neue id.
- **Immer anzeigen**: Jede Phrase kann auf immer sichtbar gesetzt werden. Immer sichtbare Phrasen werden weder durch „Maximale Sichtbarkeitsanzahl“ gekürzt noch beim Ausblenden am Ende auf schmalen Bildschirmen verworfen; dies schließt „Ausblenden“ aus. Das Einklappen der ganzen Zeile oder vollständiges Ausblenden folgt weiterhin der Einstellung „Phrasenzeile anzeigen“.
- Die Zeile zeigt das Ergebnis gemäß dem Modus des aktuellen Projekts: standardmäßig **Zusammenführen** (Phrasen des aktuellen Projekts zuerst, globale Phrasen danach; eine globale Phrase mit gleichem Anzeigenamen, gesendetem Text und Symbol wie eine Projektphrase wird in diese eingefaltet und nur einmal angezeigt, der Projekteintrag bleibt erhalten, verborgene oder leere Kopien nehmen nicht am Zusammenführen teil); bei „Projekt zuerst“ werden nur Projektphrasen gezeigt, bei leerer Projektliste mit Rückfall auf globale Phrasen. Innerhalb einer Ebene gilt die Listenreihenfolge; danach greifen die bestehenden Regeln für Ausblenden, maximale Sichtbarkeit, Breitenanpassung und automatisches Einklappen.
- Wird kein aktuelles Projekt erkannt (oder wird die Seite über einen Einstieg ohne Projekt geöffnet), ist das Projekt-Register mit einem Hinweis deaktiviert und nur Global verfügbar.

**Verhaltensoptionen** (gelten sofort nach Auswahl, kein Neustart nötig). Werte, Standardwert und Wirkung der elf Optionen:

| Option | Werte | Standardwert | Wirkung |
| --- | --- | --- | --- |
| Anzeigeposition | Unter dem Eingabefeld / Über dem Eingabefeld / Rechts neben der Werkzeugzeile | Unter dem Eingabefeld | Bestimmt, in welchem Slot die Zeile erscheint; nach dem Wechsel wandert sie sofort. Details zu den Positionen siehe „Wo die Zeile sitzt", oben. |
| Bei Klick auf eine Phrase | Direkt senden / Eingabefeld füllen | Direkt senden | „Direkt senden" verschickt die Phrase mit einem Klick, wenn das Feld leer ist und keine Anhänge vorliegen; „Eingabefeld füllen" schreibt sie nur in den Entwurf. In beiden Moden bleiben vorhandener Text oder Anhänge erhalten und die Phrase wird an der Cursorposition eingefügt. |
| Phrasenzeile anzeigen | Ganze Zeile anzeigen / Schaltflächengruppe / Zur Pille einklappen / Vollständig verbergen | Ganze Zeile anzeigen | Steuert die dauerhafte Form: „Schaltflächengruppe" verbindet die Phrasen zu einem durchgehenden Segment-Steuerelement ohne Zwischenabstand, jede bleibt klickbar, und „收起" sowie der Zahnrad-Verwaltungszugang liegen im selben Segment; die Breitenanpassung entscheidet, ob sie erscheinen (zuerst entfällt „收起", dann der Verwaltungszugang), und der Verwaltungszugang folgt außerdem dem Schalter „Verwaltungszugang anzeigen"; „Zur Pille einklappen" lässt nur eine ausklappbare Pille; „Vollständig verbergen" rendert nichts, nicht einmal die Pille, und ist nur von dieser Seite rückgängig zu machen. „Ganze Zeile anzeigen" und „Schaltflächengruppe" löschen den Einklappzustand, „Schaltflächengruppe" hebt zusätzlich das vollständige Verbergen auf. Siehe „Einklappen und Verbergen", oben. |
| Rahmen anzeigen | Mit Rahmen / Ohne Rahmen | Mit Rahmen | Schalter (an = mit Rahmen, aus = ohne Rahmen). Steuert, ob Phrasen-Schaltflächen, Zahnrad-Verwaltung, „收起"-Schaltfläche, eingeklappte Pille und die Schaltflächenvorschau auf dieser Seite einen Rand haben. „Ohne Rahmen" entfernt den Rand und nutzt die Hintergrundfarbe zur Abgrenzung; in der Schaltflächengruppe werden die Segmente durch eine 1px feine Innenlinie getrennt; der Tastatur-Fokusring bleibt unverändert. Die Option ist orthogonal zur Zeilenform: Ganze Zeile, Schaltflächengruppe und Pille unterstützen Rahmen/ohne Rahmen jeweils unabhängig, und bei „Vollständig verbergen" werden keine Schaltflächen gerendert, dort hat sie keine sichtbare Wirkung. |
| Verwaltungszugang anzeigen | Zahnrad-Symbol / Zugang verbergen | Zahnrad-Symbol | Schalter (an = Zahnrad-Symbol, aus = Zugang verbergen). Darstellung des Zugangs „Verwalten" am Zeilenende. Standardmäßig wird kein `manage.v1`-Schlüssel geschrieben (Host-Standard: `text`); die historischen Werte `text` und `icon` zeichnen dasselbe Zahnrad und erscheinen eingeschaltet, neue Auswahlen schreiben beim Einschalten `icon` und beim Ausschalten `hidden`, und ein Zurücksetzen stellt den Standard wieder her. Ausgeschaltet wird keine Verwaltungsschaltfläche gerendert, die Zeile funktioniert aber weiter und diese Seite bleibt erreichbar. |
| Beim Tippen einklappen | Automatisch einklappen / Sichtbar lassen | Automatisch einklappen | Schalter (an = automatisch einklappen, aus = sichtbar lassen). Ob die Zeile bei vorhandenem Entwurf oder Anhängen zur Pille schrumpft. „Automatisch einklappen" klappt nach dem Leeren des Entwurfs wieder aus; „Sichtbar lassen" hält die ganze Zeile dauerhaft. |
| Button-Dichte | Standard / Kompakt / Komfortabel | Standard | Passt Höhe, Innenabstand und maximale Breite aller Phrasen-Schaltflächen gemeinsam an; die Werkzeugzeile des Eingabefelds geht automatisch eine Stufe zurück. Sie fließt auch in die Breitenschätzung ein, während das Ausblenden auf schmalen Bildschirmen weiterhin mit der tatsächlichen Breite rechnet. |
| Button-Inhalt | Nur Text / Symbol zuerst / Symbol + Text | Symbol zuerst | „Symbol zuerst" zeigt nur das Symbol, wenn die Phrase eines hat, sonst den Namen; „Symbol + Text" zeigt beides nebeneinander; „Nur Text" zeigt immer den Namen. |
| Maximale Sichtbarkeitsanzahl | Alle / 3 / 5 / 8 / 12 | Alle | Begrenzt, wie viele Phrasen in einer Zeile erscheinen; die übrigen bleiben in der Liste, werden aber nicht gerendert. Immer sichtbare Phrasen bleiben stets erhalten und belegen Plätze; die übrigen Phrasen füllen das Limit in der Reihenfolge auf. Wirkt zusammen mit dem Überlaufverhalten. |
| Überlauf | Abschneiden / Umbrechen / Scrollen | Abschneiden | Standardmäßig werden Schaltflächen nach tatsächlicher Breite vom Ende her reduziert; „Umbrechen" behält alle und verteilt sie auf mehrere Zeilen; „Scrollen" behält alle in einer Zeile, die seitlich scrollt. In der Schaltflächengruppe kann die Zeile nicht umbrechen: „Umbrechen" verhält sich wie „Scrollen" (der gespeicherte Wert bleibt unverändert). In der Werkzeugzeile darf „Umbrechen" die Höhe vergrößern, während Scrollen einzeilig bleibt. |
| Einklapp-Button anzeigen | Anzeigen / Ausblenden | Anzeigen | Schalter (an = anzeigen, aus = ausblenden). Steuert, ob die Einklapp-Schaltfläche am Zeilenende am Rendern und an der Breitenanpassung teilnimmt; nach dem Ausblenden funktioniert das automatische Einklappen bei Inhalt im Feld weiterhin. |

**Phrasenpanel** (eine Zeile pro Phrase, der ganze Block teilt sich ein einziges Panel mit feinen Trennlinien):

- **Ziehen zum Sortieren**: Greife den Griff links und ziehe die Karte nach oben oder unten; beim Loslassen nimmt sie ihre neue Position ein. Mit **↑ / ↓** rechts an der Karte kannst du sie auch Schritt für Schritt verschieben. Die Listenreihenfolge entspricht der Reihenfolge der Schaltflächen in der Zeile von links nach rechts.
- **Anzeigename**: Vor dem Namensfeld steht die feste Beschriftung „Anzeigename“; sein Wert ist der Schaltflächentext und wird direkt dort bearbeitet (z. B. `提交`).
- **Symbol (pro Phrase gesetzt, nicht Teil der elf globalen Optionen)**: Links vom Namensfeld liegt die Symbol-Schaltfläche: Ohne Symbol zeigt sie „+ Symbol“, mit Symbol das Symbol und „Symbol“; ein Klick öffnet die Auswahl mit 30 ausgewählten Symbolen, gruppiert nach Entwicklungsphase (Ablauf: Weiter, Beenden, Fertig, Übergabe, Rollback; Auslieferung: Release, Deployen, Publizieren, Hotfix; Versionen: Branch, Commit, Push, Pull, Mergen; Entwicklung: Beheben, Testen, Refactor, Bauen, Doku, Terminal, Code, Konfig, Suchen; Zusammenarbeit: Aufgaben, Prüfen, Besprechen; Betrieb: Server, Datenbank, Sicherheit, Warnung), jedes mit lokalisiertem Namen; oder einem beliebigen Emoji (es zählt das erste Graphem, daher bleiben Emoji aus mehreren Codepunkten wie ❤️, 🇨🇳, 👍🏽 und 👨‍👩‍👧‍👦 vollständig); leer bedeutet kein Symbol. Die 14 eingestellten Symbole (`bolt`, `rocket`, `sparkle`, `flag`, `braces`, `brackets`, `cloud`, `chip`, `file-code`, `folder`, `key`, `lock`, `link`, `git`) erscheinen nicht mehr in der Auswahl; Phrasen, die eines davon bereits gespeichert haben, zeigen es weiterhin an. Ob das Symbol den Text ersetzt, entscheidet die globale Option „Button-Inhalt“; der Text bleibt stets in Tooltip und barrierefreiem Namen erhalten.
- **Gesendeter Text**: Das große Feld darunter trägt links die feste Beschriftung „Gesendeter Text“ und unterstützt mehrere Zeilen.
- **Schaltflächenvorschau**: Am unteren Rand jeder Karte siehst du in Echtzeit, wie die Schaltfläche aussieht und wie viele Zeichen sie sendet — so erkennst du eine zu breite Beschriftung rechtzeitig.
- **Auge**: Verbirgt oder stellt diese Phrase wieder her. Verborgen verschwindet die Schaltfläche aus der Zeile, während die Karte mit dem Abzeichen „已隐藏" im Verwaltungsbereich bleibt. Ausblenden und Immer anzeigen schließen sich gegenseitig aus.
- **Immer anzeigen (Pin)**: markiert diese Phrase als immer sichtbar, die Karte zeigt die Markierung „Immer sichtbar“; ein erneuter Klick hebt es auf. Immer sichtbare Phrasen werden weder durch „Maximal sichtbar“ noch durch Ausblenden auf schmalen Bildschirmen verborgen und schließen Ausblenden aus.
- **Kopieren / Verschieben**: kopiert oder verschiebt diese Phrase auf die andere Ebene (Global ↔ aktuelles Projekt). Kopieren behält die Quellphrase und fügt eine Kopie an; Verschieben entfernt sie aus der aktuellen Ebene und fügt sie auf der anderen an. Hat die Zielebene bereits dieselbe id, wird automatisch eine neue id vergeben; ohne aktuelles Projekt sind die Schaltflächen zum Kopieren / Verschieben ins Projekt deaktiviert. Nach der Aktion erscheint unter der Liste kurz ein Hinweis zum Ergebnis.
- **✕**: Der erste Klick verwandelt die Schaltfläche nur in „Bestätigen"; erst ein zweiter Klick innerhalb von vier Sekunden löscht die Phrase wirklich und verhindert versehentliches Löschen.
- **Phrase hinzufügen** ist die einzige primäre Schaltfläche in der Kopfzeile des Panels: Sie fügt eine leere Karte in der aktuellen Ebene an und setzt den Cursor auf die Beschriftung. Ist die Liste leer, bietet der Leerzustand dieselbe Aktion. Die Leiste **Wartung** am Ende der Liste enthält **Standardphrasen wiederherstellen** (nur im Register Global; stellt die zwei integrierten wieder her) und **Phrasen leeren** (entfernt nur die aktuelle Ebene; bei leerer Liste dort ist die Schaltfläche ausgegraut); beide wechseln beim ersten Klick in den Bestätigungszustand und führen beim zweiten aus. **Alle Einstellungen zurücksetzen** steht oben in der Einstellungsliste des Registers „Anzeige & Verhalten“ und erscheint nur, wenn mindestens eine Einstellung vom Standard abweicht (links steht „N geändert“); sie setzt die elf Optionen auf Host Config / integrierte Standardwerte zurück, ohne Phrasen einer Ebene anzutasten und ohne den Modus einzelner Projekte zurückzusetzen — ebenfalls in zwei Schritten; weicht nur eine Option ab, zeigt ihre Zeile einen Punkt und „Zurücksetzen“.

Änderungen werden sofort gespeichert und angewendet, ohne Neustart. Die Phrasen liegen im lokalen Browserspeicher (`localStorage`), entsprechend der Web-Speicher-Isolation von DSH — ein anderer Rechner oder gelöschte Websitedaten lassen sie verloren gehen. Jeder Zustand entspricht einem Schlüssel:

```text
dsh.quick-phrases.v1             Phrasenliste (id / label / text / hidden / pinned / icon)
dsh.quick-phrases.projects.v1    Projektphrasen ({ "<Projektpfad>": Phrase[] }, nur nichtleere Arrays)
dsh.quick-phrases.project-modes.v1 Projektmodus ({ "<Projektpfad>": "project" }; nur von Standard abweichende Werte, nicht gesetzt = Zusammenführen)
dsh.quick-phrases.placement.v1   Position
dsh.quick-phrases.click.v1       Klickverhalten
dsh.quick-phrases.collapsed.v1   Einklappzustand
dsh.quick-phrases.autohide.v1    Option für automatisches Einklappen
dsh.quick-phrases.hidden.v1      Zustand des vollständigen Verbergens
dsh.quick-phrases.rowstyle.v1    Form der Phrasenzeile (row / group, Standard row)
dsh.quick-phrases.manage.v1      Form des Verwaltungszugangs (icon / hidden; der historische Wert text wird wie icon angezeigt)
dsh.quick-phrases.border.v1      Rahmen (line / none)
dsh.quick-phrases.density.v1     Button-Dichte (standard / compact / comfortable)
dsh.quick-phrases.content.v1     Button-Inhalt (text / icon / both)
dsh.quick-phrases.maxcount.v1    maximale Sichtbarkeitsanzahl (all / 3 / 5 / 8 / 12)
dsh.quick-phrases.overflow.v1    Überlauf (shed / wrap / scroll)
dsh.quick-phrases.collapseentry.v1 Einklapp-Schaltfläche (show / hide)
```

Die vier segmentierten Optionen „Phrasenzeile anzeigen" haben keinen eigenen Wertschlüssel: Sie werden aus `hidden.v1`, `collapsed.v1` und `rowstyle.v1` zusammengesetzt und schreiben diese in Kombination.

**Host Config als Ausgangswert**: Der Host stellt die Konfiguration aus dem Plugin-Manager als JSON über `GET /plugins/dsh-quick-phrases/config` bereit. Der Client liest sie einmal pro Aktivierung, und sie gilt nur für Einstellungen, die **noch nie lokal geschrieben** wurden (wirkt im Speicher, ohne `localStorage` zu schreiben). Spätere Änderungen im Plugin-Manager greifen daher nach einem Neustart wieder; sobald du in den Einstellungen einen Wert wählst, gewinnt der lokale Wert. Änderungspunkt, „Zurücksetzen“ pro Zeile und „Alle Einstellungen zurücksetzen“ beziehen sich auf den wirksamen Standardwert: Host Config, falls vorhanden (mit ihren gültigen Werten), sonst die integrierten Standardwerte (werden neu berechnet, wenn Host Config später eintrifft oder sich ändert). „Zurücksetzen“ löscht den lokalen Schlüssel dieser Option und kehrt zum wirksamen Standard zurück; „Alle Einstellungen zurücksetzen“ löscht die lokalen Schlüssel der elf Optionen und übergibt wieder an Host Config / integrierte Standardwerte. Der Projektmodus (`dsh.quick-phrases.project-modes.v1`) liegt wie die Phrasenliste nur im lokalen `localStorage` und erhält keinen Anfangswert von Host Config.

## Direkt aus dem Eingabefeld öffnen

Die Schaltfläche **Verwalten** am Zeilenende führt zur selben Einstellungsseite (ist die Zeile zur Pille eingeklappt, zuerst ausklappen; in der Schaltflächengruppe liegt sie im selben Segment).

- In den Einstellungen zeigt der Schalter „Verwaltungszugang anzeigen“ eingeschaltet das Zahnrad-Symbol und ausgeschaltet den verborgenen Zugang. Standardmäßig wird kein lokaler Schlüssel geschrieben; die historischen Werte `text` und `icon` rendern dasselbe Zahnrad und erscheinen eingeschaltet, während neue Auswahlen beim Einschalten `icon` und beim Ausschalten `hidden` schreiben.
- Ist er ausgeschaltet, erscheint am Zeilenende keine Verwaltungsschaltfläche mehr und **Einstellungen → Schnellphrasen** ist der Zugangsweg.
- Falls der Einstieg in die Einstellungen in der aktuellen Oberfläche noch nicht eingebunden ist, erscheint stattdessen „请在『设置 — 快捷短语』中管理".

## Gestaltung

Schaltflächen, Felder und Karten verwenden die semantischen Tokens des Hosts (`--dsw-alias-*`, `--dsw-radius-*`, `--dsw-focus-*`) und folgen damit dem dunklen und hellen Design von DSH.

Die Vordergrundfarbe der primären Schaltfläche nutzt `--dsw-alias-label-primary-foreground`, entsprechend der Primary-Variante der Host-Schaltfläche, damit der Kontrast in beiden Themen gewahrt bleibt.

## Grenzen

- Phrasen sind reiner Text: keine Variablenauswertung, keine Befehlsausführung.
- Sie erscheinen nur rund um das Sitzungs-Eingabefeld; Hintergrundaufgaben und geplante Aufgaben bleiben unberührt.
- Die Sprache folgt der DSH-Oberflächensprache (Chinesisch / Englisch); auch die zwei Standardphrasen werden sprachabhängig lokalisiert erzeugt.

## Weitere Informationen

- Implementierungsdetails (Slots, Datenschicht, Gestaltung, Tests): [docs/ARCHITECTURE.md](ARCHITECTURE.md)
- Mitwirken: [CONTRIBUTING.md](../CONTRIBUTING.md)
- Sicherheitsmeldungen: [SECURITY.md](../SECURITY.md)
