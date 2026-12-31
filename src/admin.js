export function isAdmin(message, env) {
  const id = String(env.ADMIN_USER_ID || "").trim();
  return /^[1-9]\d*$/.test(id) && message.chat?.type === "private" &&
    Number.isSafeInteger(message.from?.id) && String(message.from.id) === id &&
    message.chat.id === message.from.id;
}

export function operationalReport(stats, env, version) {
  const monitor = stats.monitor;
  return [
    version + " · private diagnostics",
    "Webhook secret configured: " + Boolean(env.WEBHOOK_SECRET),
    "Last check: " + (monitor.checkedAt || "pending"),
    "Pending updates: " + (monitor.pending ?? "?"),
    "Last webhook error: " + (monitor.lastErrorAt || "-"),
    "Last processing error: " + (stats.lastErrorAt || "-"),
    "Alerts: " + (monitor.alerts.join(", ") || "-"),
    "Notifications: " + (env.MONITOR_ALERTS === "true" &&
      (!env.ADMIN_CHAT_ID || String(env.ADMIN_CHAT_ID) === String(env.ADMIN_USER_ID)) ? "on" : "off"),
    "Last notification: " + (monitor.lastNotifiedAt || "-"),
    "Tracking since: " + (stats.trackingSince || "-"),
    "",
    "Last 24h / total",
    ...Object.entries(stats.last24h).map(([event, n]) => event.replaceAll("_", " ") + ": " + n + " / " + stats[event]),
  ].join("\n").replace(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z/g, "$1 $2 UTC");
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
