[English](README.md) · [Русский](README.ru.md) · **Deutsch** · [Français](README.fr.md) · [Українська](README.uk.md)

# Markdown → Rich Message

**Telegram Markdown & Media Converter**

Öffentlicher Telegram-Bot, der Markdown in **Telegram Rich Messages** umwandelt.

Live-Bot: **@tgMdFormatter_bot**

Erstellt mit **GPT-6.1** · Quellcode: https://github.com/l3chat/telegram-md-bot

## Funktionen

- Markdown → Telegram Rich Message
- automatische Aufteilung zu langer Dokumente in mehrere Rich Messages
- Überschriften, Listen, Task Lists, Zitate, Tabellen, Codeblöcke, Links und Formeln
- Fotos, Audio, Sprachnachrichten, Video und Dateien innerhalb einer Rich Message
- automatische Medienverknüpfung ohne manuelle `tg://...`-Links
- Markdown als Text oder als `.md`-, `.markdown`- und `.txt`-Datei
- temporäre Entwürfe in Cloudflare Durable Objects
- automatische Löschung nach 24 Stunden
- Benutzeroberfläche auf Englisch, Russisch, Deutsch, Französisch und Ukrainisch

## Schnelle Verwendung

### Nur Text

Markdown direkt an den Bot senden:

```md
# Überschrift

Das ist **fett** und das ist *kursiv*.

- eins
- zwei
```

Der Bot erzeugt eine Rich Message. Zu lange Dokumente werden automatisch an sicheren Markdown-Grenzen aufgeteilt.

### Text mit Medien

1. Zuerst Fotos, Audio, Video, Sprachnachrichten oder Dateien senden.
2. Danach Markdown-Text oder eine `.md/.txt`-Datei senden.
3. Der Bot erzeugt die internen Telegram-Links automatisch.

Beispiel:

```md
![](photo.jpg "Beschriftung")
```

Wenn `photo.jpg` vorher gesendet wurde, wird es genau an dieser Stelle eingefügt. Nicht referenzierte Medien werden automatisch angehängt.

### Wenn Telegram eingefügten Text umformatiert

Um die Markdown-Syntax zu erhalten, sende eine UTF-8-Datei (`.md`, `.markdown` oder `.txt`) ohne Bildunterschrift. Telegram kann seinen eigenen Editor öffnen, bevor der Bot eine Nachricht erhält.

**Planung für rich-v2.3.** Ein [Markdown-Quelltexteditor als Telegram Mini App](docs/MARKDOWN_EDITOR.ru.md) hat höchste Priorität für die Bedienbarkeit. Einfügen, Bearbeiten, Dateiimport und Vorschau sind vorgesehen. Der Editor ist noch nicht verfügbar.

## Befehle

- `/help` — Hilfe
- `/test` — lokalisierte Testseite anzeigen
- `/media` — Medien im aktuellen Entwurf anzeigen
- `/send` — aktuellen Entwurf erstellen und senden
- `/clear` — Entwurf löschen
- `/privacy` — Datenschutz
- `/stats` — aktive Nutzer der letzten 24 Stunden, 7 und 30 Tage (DAU, WAU, MAU) und Rich Messages insgesamt
- `/version` — Worker- und Profilversion
- `/share` — Link zum Teilen

Die Sprache wird automatisch aus Telegram `language_code` gewählt.

Die vollständige Statistik und die Befehle `/diagnostics`, `/details`, `/security` und `/syncprofile` sind nur für den Bot-Inhaber (`ADMIN_USER_ID`) im privaten Chat verfügbar.

Alle fünf Minuten prüft der Bot, ob das private Betreibermenü aktualisiert werden muss. Es enthält die öffentlichen Befehle sowie `/ping` und `/syncprofile`. `/details` zeigt die Aktivität der letzten 24 Stunden und insgesamt, `/diagnostics` den Betriebszustand und die Warteschlange, `/security` den Schutz und Warnungen. Das öffentliche Profil wird manuell aktualisiert.

Die vollständige Statistik unter `/stats` umfasst die letzten 24 Stunden und die Gesamtzahlen für Zustellungen, einzelne Updates, Duplikate, Medien, ZIP-Dateien und Fehler. Die Erfassung der 24-Stunden-Werte beginnt mit dem Versionswechsel.

## Öffentlicher Telegram-Auftritt

Der Bot-Inhaber aktualisiert das Profil manuell mit `/syncprofile` im privaten Chat. Automatische Änderungen sind aufgrund der Telegram-Ratenbegrenzung deaktiviert.

- lokalisierte Befehlsmenüs;
- Bot-Namen;
- Kurzbeschreibung;
- vollständige Beschreibung.

Unterstützt: **EN / RU / DE / FR / UK**.

## Datenschutz

`/privacy` zeigt die lokalisierte Datenschutzerklärung.

```text
https://tg-md-bot.lechat-reg.workers.dev/privacy?lang=de
```

Separate Datei: [PRIVACY.de.md](PRIVACY.de.md).

## Architektur

```text
Telegram
   ↓ webhook
Cloudflare Worker
   ↓
DraftSession Durable Object
   ↓
Telegram Bot API / sendRichMessage
```

Für jedes Chat-/Benutzerpaar gibt es ein eigenes Durable Object. Gespeichert werden nur temporärer Markdown-Text, Telegram-`file_id`-Werte, Dateinamen/Aliase, Medienreihenfolge und Albumstatus. Die Mediendateien selbst bleiben bei Telegram.

Der Bot erkennt Mehrfachzustellungen von Telegram und überspringt bei einem erneuten Versuch nach einer vorübergehenden Störung bereits bestätigte Schritte. Ein eigenes Durable Object pro `update_id` speichert Verarbeitungsversuche und bestätigte Schritte für 24 Stunden nach dem letzten Verarbeitungsversuch.

## Grenzen

ZIP-Dateien dürfen bis zu 20 MiB groß sein. Für UTF-8-Textdateien gilt auch im Archiv eine Grenze von 1 MiB. Pro Teil dürfen die Medien zusammen bis zu 40 MiB groß sein.

Der Bot verwendet ungefähr **30.000 Zeichen** als sichere Zielgröße pro Rich Message und teilt längere Dokumente an strukturellen Markdown-Grenzen. Überschriften `#` und `##` erzwingen nicht mehr automatisch einen neuen Teil; bevorzugt wird dort nur getrennt, wenn der aktuelle Teil bereits weitgehend gefüllt ist. Pro Vorgang sind höchstens **10 Rich Messages** erlaubt. Das entspricht oft ungefähr 300.000 Zeichen, ist aber **kein starres Zeichenlimit**: die Dokumentstruktur kann die Zahl der Teile beeinflussen. Pro vorbereitetem Dokument sind derzeit höchstens **50 Medienelemente** vorgesehen.

## Demo

Vollständiges manuelles Beispiel:

- [RICH_MESSAGE_DEMO.md](RICH_MESSAGE_DEMO.md)

Im Bot:

```text
/test
```

## Entwicklung und Deployment

```bash
npm ci
npm test
npx wrangler deploy
```

### Erforderliche Cloudflare-Secrets

- `BOT_TOKEN`
- `WEBHOOK_SECRET` — erforderlich, muss mit `secret_token` in `setWebhook` übereinstimmen

Trage die numerische Telegram-ID des Inhabers als `ADMIN_USER_ID` ein. Benachrichtigungen sind standardmäßig deaktiviert. Mit `MONITOR_ALERTS=true` erhält der Inhaber im privaten Chat Meldungen über Störungen und deren Behebung. Falls gesetzt, muss `ADMIN_CHAT_ID` mit `ADMIN_USER_ID` übereinstimmen.

Die öffentlichen Endpunkte `/health/webhook` und `/health/telegram` liefern nur den Status `ok`. Details erhält der Inhaber im privaten Chat mit `/diagnostics` und `/security`.

### Antwort auf `GET /health`

```text
tg-md-bot: OK rich-v2.2.1
```

## Status

Aktive Entwicklung.

**Rich Messages + Durable Objects + automatische Medienverknüpfung + 5 Sprachen.**


## In ein Thema senden und ZIP-Pakete

Nach dem Erstellen einer Rich Message stehen zur Verfügung:

- **📤 In anderen Chat senden** — Chat direkt auswählen;
- **📌 In ein Thema senden** — vorbereiteten Inline-Befehl kopieren, das gewünschte Forum-Thema öffnen und dort einfügen. Tippe zum Senden auf das Ergebnis.

Der Bot akzeptiert außerdem ein **ZIP-Paket als Eingabe**. Das Archiv enthält eine Hauptdatei `.md`, `.markdown` oder `.txt` sowie die darin referenzierten Bilder/Medien. Das ZIP wird im Speicher entpackt und direkt in eine Rich Message umgewandelt.

Bevorzugte Namen für das Hauptdokument sind `document.md`, `document.markdown`, `README.md` und `document.txt`.

Beim Entpacken werden unsichere Pfade, verschlüsselte Archive, zu viele Dateien, übermäßige entpackte Größe und verdächtige Kompressionsraten abgewiesen. Der Bot entpackt ZIP-Dateien im Arbeitsspeicher und speichert das Archiv selbst nicht in Durable Objects. Zum Teilen im Inline-Modus speichert er die fertige Nachricht mit Text und Dateiverweisen sowie einen Hash der Absender-ID für 24 Stunden.
