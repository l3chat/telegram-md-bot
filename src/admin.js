export function isAdmin(message, env) {
  const id = String(env.ADMIN_USER_ID || "").trim();
  return /^[1-9]\d*$/.test(id) && message.chat?.type === "private" &&
    Number.isSafeInteger(message.from?.id) && String(message.from.id) === id &&
    message.chat.id === message.from.id;
}

const captions = {
  en: [
    "Activity", "Last 24h / total", "Tracking since",
    "Deliveries|unique updates|Duplicates|Starts|Rich Messages|Media|ZIP archives|Invalid documents|Errors",
    "Diagnostics", "Last check", "Pending updates", "Last Telegram webhook error", "Last processing error", "Owner menu",
    "Telegram errors|Internal errors|Webhook failures",
    "Security", "Webhook secret configured", "Notifications", "Last notification", "Active alerts",
    "Duplicates|Delivered 5+ times|Telegram 403|Telegram 429|Rate limit rejections",
    "on", "off", "pending", "No active alerts", "No monitoring data", "Last 24h", "Check overdue",
  ],
  ru: [
    "Активность", "За 24 часа / всего", "Начало учёта",
    "Доставки|Уникальные обновления|Повторы|Запуски|Rich Messages|Медиа|ZIP-архивы|Некорректные документы|Ошибки",
    "Диагностика", "Последняя проверка", "Очередь Telegram", "Последняя ошибка вебхука в Telegram", "Последняя ошибка обработки", "Меню владельца",
    "Ошибки Telegram|Внутренние ошибки|Сбои вебхука",
    "Безопасность", "Секрет вебхука задан", "Уведомления", "Последнее уведомление", "Активные предупреждения",
    "Повторы|Доставлено 5 раз и более|Ответы Telegram 403|Ответы Telegram 429|Отклонено по лимиту",
    "да", "нет", "ожидание", "Нет активных предупреждений", "Нет данных мониторинга", "За 24 часа", "Проверка просрочена",
  ],
  de: [
    "Aktivität", "24 Stunden / insgesamt", "Erfassung seit",
    "Zustellungen|Eindeutige Updates|Duplikate|Starts|Rich Messages|Medien|ZIP-Archive|Ungültige Dokumente|Fehler",
    "Diagnose", "Letzte Prüfung", "Telegram-Warteschlange", "Letzter Telegram-Webhook-Fehler", "Letzter Verarbeitungsfehler", "Betreibermenü",
    "Telegram-Fehler|Interne Fehler|Webhook-Fehler",
    "Sicherheit", "Webhook-Geheimnis gesetzt", "Benachrichtigungen", "Letzte Benachrichtigung", "Aktive Warnungen",
    "Duplikate|Mindestens 5 Zustellungen|Telegram 403|Telegram 429|Wegen Limit abgelehnt",
    "ja", "nein", "ausstehend", "Keine aktiven Warnungen", "Keine Überwachungsdaten", "Letzte 24 Stunden", "Prüfung überfällig",
  ],
  fr: [
    "Activité", "24 h / total", "Suivi depuis",
    "Livraisons|Mises à jour uniques|Doublons|Démarrages|Rich Messages|Médias|Archives ZIP|Documents invalides|Erreurs",
    "Diagnostic", "Dernier contrôle", "File Telegram", "Dernière erreur du webhook Telegram", "Dernière erreur de traitement", "Menu propriétaire",
    "Erreurs Telegram|Erreurs internes|Échecs du webhook",
    "Sécurité", "Secret du webhook configuré", "Notifications", "Dernière notification", "Alertes actives",
    "Doublons|Au moins 5 livraisons|Telegram 403|Telegram 429|Rejets pour dépassement",
    "oui", "non", "en attente", "Aucune alerte active", "Aucune donnée de suivi", "Dernières 24 h", "Contrôle en retard",
  ],
  uk: [
    "Активність", "За 24 години / загалом", "Початок обліку",
    "Доставки|Унікальні оновлення|Повтори|Запуски|Rich Messages|Медіа|ZIP-архіви|Некоректні документи|Помилки",
    "Діагностика", "Остання перевірка", "Черга Telegram", "Остання помилка вебхука Telegram", "Остання помилка обробки", "Меню власника",
    "Помилки Telegram|Внутрішні помилки|Збої вебхука",
    "Безпека", "Секрет вебхука задано", "Сповіщення", "Останнє сповіщення", "Активні попередження",
    "Повтори|Доставлено щонайменше 5 разів|Telegram 403|Telegram 429|Відхилено через ліміт",
    "так", "ні", "очікування", "Немає активних попереджень", "Немає даних моніторингу", "За 24 години", "Перевірку прострочено",
  ],
};

const alertLabels = {
  telegram_unavailable: ["Telegram unavailable", "Telegram недоступен", "Telegram nicht erreichbar", "Telegram indisponible", "Telegram недоступний"],
  webhook_unset: ["Webhook missing", "Вебхук не задан", "Webhook fehlt", "Webhook absent", "Вебхук не задано"],
  backlog: ["Persistent backlog", "Задержка в очереди", "Rückstau", "File en attente", "Затримка в черзі"],
  internal_errors: ["Internal errors", "Внутренние ошибки", "Interne Fehler", "Erreurs internes", "Внутрішні помилки"],
  webhook_errors: ["Webhook errors", "Сбои вебхука", "Webhook-Fehler", "Erreurs du webhook", "Збої вебхука"],
  repeated_update: ["Repeated update", "Многократная доставка", "Mehrfachzustellung", "Livraisons répétées", "Багаторазова доставка"],
  high_duplicate_rate: ["Frequent duplicates", "Высокая доля повторов", "Viele Duplikate", "Doublons fréquents", "Висока частка повторів"],
  media_spike: ["Media spike", "Всплеск загрузок медиа", "Viele Medienuploads", "Pic de médias", "Сплеск завантажень медіа"],
};

const fields = {
  details: ["updates", "unique_updates", "duplicates", "starts", "rich_messages", "media", "zip", "invalid_documents", "errors"],
  diagnostics: ["telegram_errors", "internal_errors", "webhook_errors"],
  security: ["duplicates", "repeat_threshold", "blocked", "rate_limits", "rejected"],
};

export function operationalReport(stats, env, version, kind, locale) {
  const [activity, totals, since, activityNames, diagnostics, checked, queue, webhook,
    processing, menu, diagnosticNames, security, secret, notifications, notified,
    alerts, securityNames, yes, no, pending, clear, unknown, day, stale] = captions[locale] || captions.en;
  const m = stats.monitor;
  const column = ["en", "ru", "de", "fr", "uk"].indexOf(locale);
  const warning = key => alertLabels[key]?.[column] || key.replaceAll("_", " ");
  const late = m.checkedAt && Date.now() - Date.parse(m.checkedAt) > 11 * 60_000;
  const enabled = env.MONITOR_ALERTS === "true" && (!env.ADMIN_CHAT_ID ||
    String(env.ADMIN_CHAT_ID).trim() === String(env.ADMIN_USER_ID).trim());
  const line = (name, value) => name + ": " + (value ?? "—");
  const check = line(checked, m.checkedAt ? m.checkedAt + (late ? " ⚠ " + stale : "") : unknown);
  const names = { details: activityNames, diagnostics: diagnosticNames, security: securityNames };
  const labels = names[kind].split("|");
  const counts = fields[kind].map((key, i) => line(labels[i], kind === "details"
    ? stats.last24h[key] + " / " + stats[key] : stats.last24h[key]));
  let lines;
  if (kind === "details") {
    lines = [activity, line(since, stats.trackingSince), "", totals, ...counts];
  } else if (kind === "diagnostics") {
    lines = [diagnostics + " · " + version, check, line(queue, m.pending ?? "?"),
      line(webhook, m.lastErrorAt), line(processing, stats.lastErrorAt),
      line(menu, stats.menuReady ? yes : pending), "", day, ...counts];
  } else {
    lines = [security, line(secret, env.WEBHOOK_SECRET ? yes : no),
      line(notifications, enabled ? yes : no), line(notified, m.lastNotifiedAt),
      "", alerts, check, ...(m.alerts.length ? m.alerts.map(x => "• " + warning(x))
        : [!m.checkedAt ? unknown : late ? stale : clear]), "", day, ...counts];
  }
  return lines.join("\n").replace(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z/g, "$1 $2 UTC");
}

// Telegram entity offsets use UTF-16 code units, as do JS string lengths.
export function formatReport(text) {
  const entities = [];
  let offset = 0;
  let heading = true;
  for (const line of text.split("\n")) {
    if (line && heading) {
      entities.push({ type: "bold", offset, length: line.length });
    } else if (line) {
      const start = line.indexOf(": ");
      if (start >= 0 && start + 2 < line.length) {
        entities.push({ type: "code", offset: offset + start + 2, length: line.length - start - 2 });
      }
    }
    heading = !line;
    offset += line.length + 1;
  }
  return { text, entities };
}
