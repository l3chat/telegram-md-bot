import { publicBotConfig, PUBLIC_LOCALES, BOT_PUBLIC_CONFIG_VERSION } from "./bot-profile.js";

const labels = {
  ru: ["Активность и обработка за сутки и за всё время", "Работа бота и очередь Telegram", "Защита, повторы и оповещения", "Проверить отклик", "Обновить профиль и меню"],
  en: ["Activity in the last 24 hours and all time", "Bot health and Telegram queue", "Protection, duplicates and alerts", "Check response", "Refresh profile and menus"],
  de: ["Aktivität der letzten 24 Stunden und insgesamt", "Bot-Status und Telegram-Warteschlange", "Schutz, Duplikate und Warnungen", "Antwort prüfen", "Profil und Menüs aktualisieren"],
  fr: ["Activité sur 24 h et depuis le début", "État du bot et file Telegram", "Protection, doublons et alertes", "Tester la réponse", "Actualiser le profil et les menus"],
  uk: ["Активність за добу й за весь час", "Стан бота та черга Telegram", "Захист, повтори та сповіщення", "Перевірити відгук", "Оновити профіль і меню"],
};
const extra = ["details", "diagnostics", "security", "ping", "syncprofile"];
const languages = ["", ...PUBLIC_LOCALES];
const version = BOT_PUBLIC_CONFIG_VERSION + ":owner-1";

export function ownerCommands(locale) {
  const names = labels[locale] || labels.en;
  return [...extra.map((command, i) => ({ command, description: names[i] })),
    ...publicBotConfig(locale).commands];
}

export function ownerHelp(locale) {
  const titles = { ru: "Команды владельца", en: "Owner commands", de: "Betreiberbefehle",
    fr: "Commandes du propriétaire", uk: "Команди власника" };
  return "## " + (titles[locale] || titles.en) + "\n\n" + extra.map((cmd, i) => "`/" + cmd + "` — " + (labels[locale] || labels.en)[i]).join("\n\n");
}

function owner(env) {
  const id = String(env.ADMIN_USER_ID || "").trim();
  return /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)) ? Number(id) : null;
}

export function menuReady(state, env) {
  return Boolean(state?.ready && state.id === owner(env) && state.version === version);
}

async function apply(token, id, language, remove) {
  const method = remove ? "deleteMyCommands" : "setMyCommands";
  const payload = { scope: { type: "chat", chat_id: id } };
  if (language) payload.language_code = language;
  if (!remove) payload.commands = ownerCommands(language || "en");
  const res = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(8000),
  });
  const result = await res.json();
  if (!res.ok || !result.ok) {
    const error = new Error("Owner menu request failed");
    error.delay = Number(result.parameters?.retry_after || 0);
    throw error;
  }
}

// Only the global StatsStore runs this job. Persist progress after each
// language so a rate limit does not replay successful requests.
export async function syncOwnerMenu(storage, env, force = false) {
  const id = owner(env);
  let state = await storage.get("ownerMenu");
  if (!env.BOT_TOKEN || (!id && !state)) return false;
  if (!force && menuReady(state, env)) return true;
  if (state?.retryAt > Date.now() && state.id === id) return false;
  try {
    if (state && state.id !== id) {
      if (!state.removing) {
        state = { id: state.id, removing: true, next: 0 };
        await storage.put("ownerMenu", state);
      }
      if (state.retryAt > Date.now()) return false;
      while (state.next < languages.length) {
        await apply(env.BOT_TOKEN, state.id, languages[state.next], true);
        state.next++;
        await storage.put("ownerMenu", state);
      }
      await storage.delete("ownerMenu");
      state = null;
    }
    if (!id) return false;
    if (force || state?.version !== version) {
      state = { id, version, next: 0 };
      await storage.put("ownerMenu", state);
    }
    while (state.next < languages.length) {
      await apply(env.BOT_TOKEN, id, languages[state.next], false);
      state.next++;
      state.ready = state.next === languages.length;
      await storage.put("ownerMenu", state);
    }
    return true;
  } catch (error) {
    if (state) await storage.put("ownerMenu", { ...state,
      retryAt: Date.now() + Math.max(60, error.delay || 0) * 1000 });
    console.warn("Owner menu refresh deferred");
    return false;
  }
}
