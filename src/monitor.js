const MINUTE = 60_000;
const COOLDOWN = 30 * MINUTE;
const CHECK_GAP = 11 * MINUTE;

// Keep the webhook URL, bot token and raw error text out of storage and reports.
export function monitorSummary(state = {}) {
  return {
    checkedAt: state.checkedAt || null,
    pending: state.pending ?? null,
    lastErrorAt: state.lastErrorAt || null,
    alerts: state.alerts || [],
    lastNotifiedAt: state.lastNotifiedAt || null,
  };
}

async function telegram(token, method, payload) {
  const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error("Telegram request failed");
  return result.result;
}

function adminChat(env) {
  const admin = String(env.ADMIN_USER_ID || "").trim();
  if (env.MONITOR_ALERTS !== "true" || !/^[1-9]\d*$/.test(admin)) return null;
  if (env.ADMIN_CHAT_ID && String(env.ADMIN_CHAT_ID).trim() !== admin) return null;
  return admin;
}

function sample(now, previous, webhook, windows) {
  const alerts = [];
  const continuous = now - Date.parse(previous.checkedAt) <= CHECK_GAP;
  const pending = webhook?.pending_update_count ?? null;
  const queueSince = pending > 10 ? (continuous && previous.queueSince) || now : null;
  const errorTime = Number(webhook?.last_error_date) * 1000;
  const recent500 = errorTime > now - CHECK_GAP && /\b500\b/.test(webhook?.last_error_message);
  const last500 = recent500 ? errorTime : null;

  if (!webhook) alerts.push("telegram_unavailable");
  else if (!webhook.url) alerts.push("webhook_unset");
  if (queueSince !== null && now - queueSince >= 5 * MINUTE) alerts.push("backlog");
  if (windows[5].internal_errors >= 3) alerts.push("internal_errors");
  // getWebhookInfo exposes only the last error. Count actual 500s from the
  // worker separately and also detect a new 500 on consecutive health checks.
  if (windows[5].webhook_errors >= 3 ||
      (continuous && previous.last500 && last500 > previous.last500)) {
    alerts.push("webhook_errors");
  }
  if (windows[15].repeat_threshold > 0) alerts.push("repeated_update");
  if (windows[15].updates >= 20 && windows[15].duplicates / windows[15].updates > 0.2) {
    alerts.push("high_duplicate_rate");
  }
  if (windows[60].media > 100) alerts.push("media_spike");

  return {
    ...previous,
    alerts,
    checkedAt: new Date(now).toISOString(),
    pending,
    queueSince,
    last500,
    lastErrorAt: errorTime > 0 ? new Date(errorTime).toISOString() : previous.lastErrorAt || null,
  };
}

export async function checkMonitor(storage, env, readWindows) {
  const previous = await storage.get("monitor") || {};
  const now = Date.now();
  if (now - Date.parse(previous.checkedAt) < MINUTE) return monitorSummary(previous);

  let webhook;
  try {
    if (env.BOT_TOKEN) webhook = await telegram(env.BOT_TOKEN, "getWebhookInfo", {});
  } catch {
    // Network failures are reflected in the snapshot without logging secrets.
  }
  const windows = await readWindows(now);
  const current = sample(now, previous, webhook, windows);
  const chatId = adminChat(env);
  const incident = current.alerts.length > 0;
  const due = incident ? !previous.alertAttempt || now - previous.alertAttempt >= COOLDOWN
    : previous.announced && (!previous.recoveryAttempt || now - previous.recoveryAttempt >= COOLDOWN);
  if (!chatId || !env.BOT_TOKEN || !due) {
    await storage.put("monitor", current);
    return monitorSummary(current);
  }

  // Reserve the attempt before sending so a timeout or restart cannot cause a storm.
  if (incident) current.alertAttempt = now;
  else current.recoveryAttempt = now;
  await storage.put("monitor", current);
  const text = incident
    ? ["⚠️ Markdown bot — Security & Stability", ...current.alerts,
      "Queue: " + (current.pending ?? "?"),
      "15 min: " + windows[15].updates + " deliveries, " + windows[15].duplicates + " duplicates",
      "5 min: " + windows[5].internal_errors + " internal errors"].join("\n")
    : "✅ Markdown bot — monitored indicators are back within limits.";
  try {
    await telegram(env.BOT_TOKEN, "sendMessage", { chat_id: chatId, text });
  } catch {
    console.error("Monitor notification failed");
    return monitorSummary(current);
  }
  current.lastNotifiedAt = current.checkedAt;
  current.announced = incident;
  await storage.put("monitor", current);
  return monitorSummary(current);
}
