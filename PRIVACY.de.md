# Datenschutz — Telegram Markdown Formatter

**Bot:** @tgMdFormatter_bot

Erstellt mit **GPT-6.1** · GitHub: https://github.com/l3chat/telegram-md-bot

Der Bot verarbeitet nur Inhalte, die Benutzer zur Erstellung von Telegram Rich Messages senden.

## Temporär gespeicherte Daten

- Markdown-Text;
- Telegram-`file_id`-Werte;
- Dateinamen oder temporäre Aliase;
- Medienreihenfolge;
- Album-/Entwurfsstatus.

Entwürfe sind nach Chat und Benutzer getrennt.

## Speicherdauer

Entwürfe werden gelöscht:

- nach erfolgreicher Erstellung der Rich Message; oder
- automatisch spätestens 24 Stunden nach der letzten Aktivität.

Mediendateien selbst werden **nicht in Durable Objects kopiert**. Verwendet werden Telegram-Dateireferenzen.

Der Bot entpackt ZIP-Dateien im Arbeitsspeicher und speichert das Archiv selbst nicht in Durable Objects. Zum Teilen im Inline-Modus speichert er die fertige Nachricht mit Text und Dateiverweisen sowie einen Hash der Absender-ID für 24 Stunden.

Um Mehrfachzustellungen zu erkennen, speichert der Bot die Anzahl der Versuche, den Status und bestätigte Schritte in einem eigenen Durable Object pro `update_id`. Diese Daten bleiben nach dem letzten Verarbeitungsversuch 24 Stunden lang gespeichert.

## Nutzungsstatistik und Überwachung

Die Nutzerstatistik erfasst einen gesalzenen SHA-256-Hash der Nutzer-ID, die letzte Aktivität, den ersten Start, die erste Verweisquelle und ob eine Rich Message erstellt wurde. Nach 30 Tagen Inaktivität löscht der Bot die Einträge bei der nächsten Nutzeraktivität. Die Gesamtzähler bleiben ohne Nachrichteninhalte erhalten.

Der öffentliche Befehl `/stats` zeigt die Zahl der aktiven Nutzer und die Gesamtzahl der Rich Messages. Nur der Bot-Inhaber kann im privaten Chat die vollständige Statistik einsehen und dort auf Wunsch Störungsmeldungen erhalten. Der Bot speichert die private Chat-ID des Betreibers, um das Menü zu pflegen und bei einem Zugriffswechsel zu entfernen.

## Nutzung der Daten

Eingesandte Inhalte werden nicht für Werbung, Profiling oder Modelltraining verwendet.

Benutzerdaten werden nicht verkauft.

Telegram und Cloudflare können technische Anfrage-, Zustell- und Infrastrukturmetadaten gemäß ihren eigenen Diensten und Richtlinien verarbeiten.

## Öffentliche Datenschutzseite

https://tg-md-bot.lechat-reg.workers.dev/privacy?lang=de
