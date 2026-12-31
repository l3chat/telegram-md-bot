# Privacy Notice — Telegram Markdown Formatter

**Bot:** @tgMdFormatter_bot

This notice describes how the bot handles data when converting Markdown and media into Telegram Rich Messages.

## English

### What is processed

The bot processes only content that users send to it for formatting, including Markdown text or text files and Telegram media references.

A temporary draft may contain:

- Markdown text;
- Telegram `file_id` values;
- file names or temporary aliases;
- media ordering;
- album/draft state.

### Storage and deletion

Temporary draft state is stored in a Cloudflare Durable Object isolated by chat and user.

The draft is deleted:

- immediately after successful Rich Message assembly; or
- automatically no later than 24 hours after the latest draft activity.

Media binaries are **not copied into Durable Object storage**. The bot stores Telegram `file_id` references to media already hosted by Telegram.

The bot unpacks ZIP files in memory. It keeps no archive bytes in Durable Objects. For inline sharing it stores the prepared message, including text and file references, and a hash of the sender’s ID for 24 hours.

To recognize repeat deliveries, a separate Durable Object for each `update_id` stores attempt counts, status and confirmed steps for 24 hours after the last processing attempt.

Active-user statistics use a salted SHA-256 hash of the user ID, last activity, first start time, first referral source and whether a Rich Message was created. Records older than 30 days are removed on the next user activity. Aggregate counters persist without message content.

Public `/stats` shows active user counts and the total number of Rich Messages. Only the owner can view detailed statistics in a private chat or opt in to receive operational alerts there. The bot stores the owner’s private chat ID to maintain the owner menu and remove it when access changes.

### Use of data

The bot does not use submitted content for advertising, profiling, or model training.

The bot does not sell user data.

Telegram and Cloudflare may process technical request, delivery, and infrastructure metadata according to their own services and policies.

### Source code

The implementation is public:

https://github.com/l3chat/telegram-md-bot

---

## Русский

Бот обрабатывает только содержимое, которое пользователь отправляет для создания Rich Message.

Во временном черновике могут храниться Markdown-текст, Telegram `file_id`, имена/псевдонимы файлов, порядок медиа и состояние альбома.

Черновик изолирован по чату и пользователю и удаляется после успешной сборки либо автоматически не позднее чем через 24 часа после последней активности.

Сами медиафайлы в Durable Object не копируются — используются Telegram `file_id`.

Бот распаковывает ZIP в памяти и не сохраняет сам архив в Durable Objects. Для отправки через inline-режим бот хранит готовое сообщение с текстом и ссылками на файлы, а также хеш ID отправителя в течение 24 часов.

Для распознавания повторных доставок бот хранит число попыток, статус и подтверждённые шаги в отдельном Durable Object для каждого `update_id`. Срок хранения — 24 часа с последней попытки обработки.

Для статистики активности бот хранит SHA-256-хеш ID пользователя с солью, время последней активности и первого запуска, первый источник перехода и отметку о создании Rich Message. Записи без активности дольше 30 дней удаляются при следующей активности пользователей. Сводные счётчики сохраняются без содержимого сообщений.

Публичная команда `/stats` показывает число активных пользователей и общее количество Rich Messages. Только владелец видит полную статистику в личном чате и может включить там уведомления о сбоях. Бот хранит идентификатор личного чата владельца, чтобы обновлять его меню и убирать его при смене доступа.

Контент не используется для рекламы, профилирования или обучения моделей. Пользовательские данные не продаются.

---

## Deutsch

Der Bot verarbeitet nur Inhalte, die Benutzer zur Erstellung von Rich Messages senden.

Temporäre Entwürfe können Markdown-Text, Telegram-`file_id`-Werte, Dateinamen/Aliase, Medienreihenfolge und Albumstatus enthalten.

Entwürfe sind nach Chat und Benutzer getrennt und werden nach erfolgreicher Erstellung oder spätestens 24 Stunden nach der letzten Aktivität automatisch gelöscht.

Mediendateien selbst werden nicht in Durable Objects kopiert; es werden Telegram-`file_id`-Referenzen verwendet.

Der Bot entpackt ZIP-Dateien im Arbeitsspeicher und speichert das Archiv selbst nicht in Durable Objects. Zum Teilen im Inline-Modus speichert er die fertige Nachricht mit Text und Dateiverweisen sowie einen Hash der Absender-ID für 24 Stunden.

Um Mehrfachzustellungen zu erkennen, speichert der Bot die Anzahl der Versuche, den Status und bestätigte Schritte in einem eigenen Durable Object pro `update_id`. Diese Daten bleiben nach dem letzten Verarbeitungsversuch 24 Stunden lang gespeichert.

Die Nutzerstatistik erfasst einen gesalzenen SHA-256-Hash der Nutzer-ID, die letzte Aktivität, den ersten Start, die erste Verweisquelle und ob eine Rich Message erstellt wurde. Nach 30 Tagen Inaktivität löscht der Bot die Einträge bei der nächsten Nutzeraktivität. Die Gesamtzähler bleiben ohne Nachrichteninhalte erhalten.

Der öffentliche Befehl `/stats` zeigt die Zahl der aktiven Nutzer und die Gesamtzahl der Rich Messages. Nur der Bot-Inhaber kann im privaten Chat die vollständige Statistik einsehen und dort auf Wunsch Störungsmeldungen erhalten. Der Bot speichert die private Chat-ID des Betreibers, um das Menü zu pflegen und bei einem Zugriffswechsel zu entfernen.

Eingesandte Inhalte werden nicht für Werbung, Profiling oder Modelltraining verwendet. Benutzerdaten werden nicht verkauft.

---

## Français

Le bot traite uniquement le contenu envoyé par l’utilisateur afin de créer des Rich Messages.

Les brouillons temporaires peuvent contenir du texte Markdown, des `file_id` Telegram, des noms/alias de fichiers, l’ordre des médias et l’état d’un album.

Les brouillons sont isolés par discussion et utilisateur et sont supprimés après l’assemblage réussi ou automatiquement au plus tard 24 heures après la dernière activité.

Les fichiers médias eux-mêmes ne sont pas copiés dans Durable Objects ; le bot utilise les références `file_id` de Telegram.

Le bot décompresse le ZIP en mémoire et ne conserve pas l’archive dans les Durable Objects. Pour le partage en mode inline, il conserve pendant 24 heures le message préparé avec son texte, les références aux fichiers et un hachage de l’identifiant de l’expéditeur.

Pour détecter les doublons, le bot conserve le nombre de tentatives, l’état et les étapes confirmées dans un Durable Object distinct par `update_id` pendant 24 heures après la dernière tentative de traitement.

Les statistiques d’activité utilisent un hachage SHA-256 salé de l’identifiant utilisateur, la dernière activité, le premier démarrage, la première source de trafic et une indication de création d’un Rich Message. Après 30 jours d’inactivité, les entrées sont supprimées à la prochaine activité d’un utilisateur. Les compteurs cumulés persistent sans contenu des messages.

La commande publique `/stats` affiche le nombre d’utilisateurs actifs et le total des Rich Messages. Seul le propriétaire peut consulter les statistiques complètes en privé et y activer les alertes en cas d’incident. Le bot conserve l’identifiant du chat privé du propriétaire pour gérer son menu et le retirer en cas de changement d’accès.

Le contenu envoyé n’est pas utilisé pour la publicité, le profilage ou l’entraînement de modèles. Les données utilisateur ne sont pas vendues.

---

## Українська

Бот обробляє лише вміст, який користувач надсилає для створення Rich Message.

У тимчасовій чернетці можуть зберігатися Markdown-текст, Telegram `file_id`, назви/псевдоніми файлів, порядок медіа та стан альбому.

Чернетки ізольовані за чатом і користувачем та видаляються після успішного складання або автоматично не пізніше ніж через 24 години після останньої активності.

Самі медіафайли до Durable Object не копіюються — використовуються Telegram `file_id`.

Бот розпаковує ZIP у пам’яті й не зберігає сам архів у Durable Objects. Для надсилання в режимі inline бот зберігає готове повідомлення з текстом і посиланнями на файли, а також хеш ID відправника протягом 24 годин.

Для розпізнавання повторних доставок бот зберігає кількість спроб, стан і підтверджені кроки в окремому Durable Object для кожного `update_id` протягом 24 годин після останньої спроби обробки.

Для статистики активності бот зберігає SHA-256-хеш ID користувача із сіллю, час останньої активності й першого запуску, перше джерело переходу та позначку про створення Rich Message. Записи без активності понад 30 днів видаляються під час наступної активності користувачів. Сукупні лічильники зберігаються без вмісту повідомлень.

Публічна команда `/stats` показує кількість активних користувачів і загальну кількість Rich Messages. Лише власник бачить повну статистику в особистому чаті й може ввімкнути там сповіщення про збої. Бот зберігає ідентифікатор приватного чату власника, щоб оновлювати меню й прибирати його в разі зміни доступу.

Вміст не використовується для реклами, профілювання чи навчання моделей. Дані користувачів не продаються.
