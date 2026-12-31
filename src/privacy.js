const PRIVACY = {
  en: {
    title: "Privacy",
    intro: "Markdown Formatter processes only the content you send to the bot in order to build Telegram Rich Messages.",
    bullets: [
      "Temporary drafts may contain Markdown text, Telegram file_id values, file names or aliases, media order and album state.",
      "Draft state is isolated by chat and user and is automatically removed after successful assembly or after at most 24 hours.",
      "Media binaries are not copied into Durable Object storage; Telegram-hosted file references are used instead.",
      "The bot unpacks ZIP files in memory. It keeps no archive bytes in Durable Objects. For inline sharing it stores the prepared message, including text and file references, and a hash of the sender’s ID for 24 hours.",
      "To recognize repeat deliveries, a separate Durable Object for each update_id stores attempt counts, status and confirmed steps for 24 hours after the last processing attempt.",
      "Active-user statistics use a salted SHA-256 hash of the user ID, last activity, first start time, first referral source and whether a Rich Message was created. Records older than 30 days are removed on the next user activity. Aggregate counters persist without message content.",
      "Public /stats shows active user counts and the total number of Rich Messages. Only the owner can view detailed statistics in a private chat or opt in to receive operational alerts there. The bot stores the owner’s private chat ID to maintain the owner menu and remove it when access changes.",
      "The bot does not use submitted content for advertising, profiling or model training.",
      "The bot does not sell user data.",
      "Telegram and Cloudflare may process request and delivery metadata according to their own services and policies.",
    ],
    source: "Source code and implementation details are available in the public GitHub repository.",
  },
  ru: {
    title: "Конфиденциальность",
    intro: "Markdown Formatter обрабатывает только тот контент, который вы отправляете боту для создания Telegram Rich Messages.",
    bullets: [
      "Временный черновик может содержать Markdown-текст, Telegram file_id, имена или псевдонимы файлов, порядок медиа и состояние альбома.",
      "Черновик изолирован по чату и пользователю и удаляется после успешной сборки либо автоматически не позднее чем через 24 часа.",
      "Сами медиафайлы не копируются в хранилище Durable Object — используются ссылки file_id, уже хранящиеся в Telegram.",
      "Бот распаковывает ZIP в памяти и не сохраняет сам архив в Durable Objects. Для отправки через inline-режим бот хранит готовое сообщение с текстом и ссылками на файлы, а также хеш ID отправителя в течение 24 часов.",
      "Для распознавания повторных доставок бот хранит число попыток, статус и подтверждённые шаги в отдельном Durable Object для каждого update_id. Срок хранения — 24 часа с последней попытки обработки.",
      "Для статистики активности бот хранит SHA-256-хеш ID пользователя с солью, время последней активности и первого запуска, первый источник перехода и отметку о создании Rich Message. Записи без активности дольше 30 дней удаляются при следующей активности пользователей. Сводные счётчики сохраняются без содержимого сообщений.",
      "Публичная команда /stats показывает число активных пользователей и общее количество Rich Messages. Только владелец видит полную статистику в личном чате и может включить там уведомления о сбоях. Бот хранит идентификатор личного чата владельца, чтобы обновлять его меню и убирать его при смене доступа.",
      "Бот не использует присланный контент для рекламы, профилирования или обучения моделей.",
      "Бот не продаёт пользовательские данные.",
      "Telegram и Cloudflare могут обрабатывать технические данные доставки и запросов в рамках собственных сервисов и политик.",
    ],
    source: "Исходный код и детали реализации доступны в публичном GitHub-репозитории.",
  },
  de: {
    title: "Datenschutz",
    intro: "Markdown Formatter verarbeitet nur Inhalte, die du dem Bot sendest, um Telegram Rich Messages zu erstellen.",
    bullets: [
      "Temporäre Entwürfe können Markdown-Text, Telegram-file_id-Werte, Dateinamen oder Aliase, Medienreihenfolge und Albumstatus enthalten.",
      "Entwürfe sind pro Chat und Benutzer getrennt und werden nach erfolgreicher Erstellung oder spätestens nach 24 Stunden automatisch gelöscht.",
      "Mediendateien selbst werden nicht in Durable Objects kopiert; verwendet werden Telegram-Dateireferenzen.",
      "Der Bot entpackt ZIP-Dateien im Arbeitsspeicher und speichert das Archiv selbst nicht in Durable Objects. Zum Teilen im Inline-Modus speichert er die fertige Nachricht mit Text und Dateiverweisen sowie einen Hash der Absender-ID für 24 Stunden.",
      "Um Mehrfachzustellungen zu erkennen, speichert der Bot die Anzahl der Versuche, den Status und bestätigte Schritte in einem eigenen Durable Object pro update_id. Diese Daten bleiben nach dem letzten Verarbeitungsversuch 24 Stunden lang gespeichert.",
      "Die Nutzerstatistik erfasst einen gesalzenen SHA-256-Hash der Nutzer-ID, die letzte Aktivität, den ersten Start, die erste Verweisquelle und ob eine Rich Message erstellt wurde. Nach 30 Tagen Inaktivität löscht der Bot die Einträge bei der nächsten Nutzeraktivität. Die Gesamtzähler bleiben ohne Nachrichteninhalte erhalten.",
      "Der öffentliche Befehl /stats zeigt die Zahl der aktiven Nutzer und die Gesamtzahl der Rich Messages. Nur der Bot-Inhaber kann im privaten Chat die vollständige Statistik einsehen und dort auf Wunsch Störungsmeldungen erhalten. Der Bot speichert die private Chat-ID des Betreibers, um das Menü zu pflegen und bei einem Zugriffswechsel zu entfernen.",
      "Eingesandte Inhalte werden nicht für Werbung, Profiling oder Modelltraining verwendet.",
      "Benutzerdaten werden nicht verkauft.",
      "Telegram und Cloudflare können technische Anfrage- und Zustelldaten im Rahmen ihrer eigenen Dienste und Richtlinien verarbeiten.",
    ],
    source: "Quellcode und Implementierungsdetails sind im öffentlichen GitHub-Repository verfügbar.",
  },
  fr: {
    title: "Confidentialité",
    intro: "Markdown Formatter traite uniquement le contenu que vous envoyez au bot afin de créer des Rich Messages Telegram.",
    bullets: [
      "Les brouillons temporaires peuvent contenir le texte Markdown, des file_id Telegram, des noms ou alias de fichiers, l’ordre des médias et l’état d’un album.",
      "Les brouillons sont isolés par discussion et utilisateur et sont supprimés après l’assemblage réussi ou automatiquement au plus tard après 24 heures.",
      "Les fichiers médias eux-mêmes ne sont pas copiés dans Durable Objects ; le bot utilise les références déjà hébergées par Telegram.",
      "Le bot décompresse le ZIP en mémoire et ne conserve pas l’archive dans les Durable Objects. Pour le partage en mode inline, il conserve pendant 24 heures le message préparé avec son texte, les références aux fichiers et un hachage de l’identifiant de l’expéditeur.",
      "Pour détecter les doublons, le bot conserve le nombre de tentatives, l’état et les étapes confirmées dans un Durable Object distinct par update_id pendant 24 heures après la dernière tentative de traitement.",
      "Les statistiques d’activité utilisent un hachage SHA-256 salé de l’identifiant utilisateur, la dernière activité, le premier démarrage, la première source de trafic et une indication de création d’un Rich Message. Après 30 jours d’inactivité, les entrées sont supprimées à la prochaine activité d’un utilisateur. Les compteurs cumulés persistent sans contenu des messages.",
      "La commande publique /stats affiche le nombre d’utilisateurs actifs et le total des Rich Messages. Seul le propriétaire peut consulter les statistiques complètes en privé et y activer les alertes en cas d’incident. Le bot conserve l’identifiant du chat privé du propriétaire pour gérer son menu et le retirer en cas de changement d’accès.",
      "Le contenu envoyé n’est pas utilisé pour la publicité, le profilage ou l’entraînement de modèles.",
      "Les données utilisateur ne sont pas vendues.",
      "Telegram et Cloudflare peuvent traiter des métadonnées techniques de requête et de livraison selon leurs propres services et politiques.",
    ],
    source: "Le code source et les détails d’implémentation sont disponibles dans le dépôt GitHub public.",
  },
  uk: {
    title: "Конфіденційність",
    intro: "Markdown Formatter обробляє лише той вміст, який ви надсилаєте боту для створення Telegram Rich Messages.",
    bullets: [
      "Тимчасова чернетка може містити Markdown-текст, Telegram file_id, назви або псевдоніми файлів, порядок медіа та стан альбому.",
      "Чернетки ізольовані за чатом і користувачем та видаляються після успішного складання або автоматично не пізніше ніж через 24 години.",
      "Самі медіафайли не копіюються до Durable Object — використовуються посилання file_id, що вже зберігаються в Telegram.",
      "Бот розпаковує ZIP у пам’яті й не зберігає сам архів у Durable Objects. Для надсилання в режимі inline бот зберігає готове повідомлення з текстом і посиланнями на файли, а також хеш ID відправника протягом 24 годин.",
      "Для розпізнавання повторних доставок бот зберігає кількість спроб, стан і підтверджені кроки в окремому Durable Object для кожного update_id протягом 24 годин після останньої спроби обробки.",
      "Для статистики активності бот зберігає SHA-256-хеш ID користувача із сіллю, час останньої активності й першого запуску, перше джерело переходу та позначку про створення Rich Message. Записи без активності понад 30 днів видаляються під час наступної активності користувачів. Сукупні лічильники зберігаються без вмісту повідомлень.",
      "Публічна команда /stats показує кількість активних користувачів і загальну кількість Rich Messages. Лише власник бачить повну статистику в особистому чаті й може ввімкнути там сповіщення про збої. Бот зберігає ідентифікатор приватного чату власника, щоб оновлювати меню й прибирати його в разі зміни доступу.",
      "Надісланий вміст не використовується для реклами, профілювання чи навчання моделей.",
      "Дані користувачів не продаються.",
      "Telegram і Cloudflare можуть обробляти технічні дані запитів і доставки відповідно до власних сервісів і політик.",
    ],
    source: "Вихідний код і деталі реалізації доступні у публічному GitHub-репозиторії.",
  },
};

function privacyLocale(value) {
  const raw = String(value || "").toLowerCase().split(/[-_]/)[0];
  return PRIVACY[raw] ? raw : "en";
}

function privacyMarkdown(locale, publicUrl) {
  const lang = privacyLocale(locale);
  const p = PRIVACY[lang];
  const lines = [
    "# " + p.title,
    "",
    p.intro,
    "",
    ...p.bullets.map((item) => "- " + item),
    "",
    p.source,
    "",
    "Built with GPT-6.1.",
    "GitHub: https://github.com/l3chat/telegram-md-bot",
  ];
  if (publicUrl) {
    lines.push("", "Privacy page: " + publicUrl);
  }
  return lines.join("\n");
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function privacyHtml(locale) {
  const lang = privacyLocale(locale);
  const p = PRIVACY[lang];
  const links = ["en", "ru", "de", "fr", "uk"]
    .map((code) => '<a href="/privacy?lang=' + code + '">' + code.toUpperCase() + "</a>")
    .join(" · ");

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(p.title)} — Markdown Formatter</title>
<style>
body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.55}
h1{margin-bottom:.3em} .langs{margin-bottom:2em} li{margin:.7em 0}
footer{margin-top:2em;color:#666;font-size:.95em}
</style>
</head>
<body>
<div class="langs">${links}</div>
<h1>${escapeHtml(p.title)}</h1>
<p>${escapeHtml(p.intro)}</p>
<ul>${p.bullets.map((x) => "<li>" + escapeHtml(x) + "</li>").join("")}</ul>
<footer>${escapeHtml(p.source)}<br>
Built with GPT-6.1 · <a href="https://github.com/l3chat/telegram-md-bot">github.com/l3chat/telegram-md-bot</a>
</footer>
</body>
</html>`;
}

export {
  PRIVACY,
  privacyLocale,
  privacyMarkdown,
  privacyHtml,
};
