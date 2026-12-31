import { syncOwnerMenu, menuReady } from "./owner-menu.js";
import { checkMonitor, monitorSummary } from "./monitor.js";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const RETENTION_MS = 30 * DAY_MS;

async function sha256(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function emptyCounters() {
  return {
    updates: 0,
    unique_updates: 0,
    duplicates: 0,
    starts: 0,
    rich_messages: 0,
    media: 0,
    zip: 0,
    errors: 0,
    telegram_errors: 0,
    internal_errors: 0,
    webhook_errors: 0,
    invalid_documents: 0,
    blocked: 0,
    rate_limits: 0,
    rejected: 0,
    repeat_threshold: 0,
  };
}

// A rolling day crosses at most 25 UTC hour boundaries. Only the current
// hour is rewritten per event. Slots use absolute minute keys to ignore old data.
function hourKey(hour) {
  return "activity:" + (hour % 25);
}

async function windowCounts(storage, now, lengths) {
  const minute = Math.floor(now / MINUTE_MS);
  const hour = Math.floor(minute / 60);
  const windows = Object.fromEntries(lengths.map(length => [length, emptyCounters()]));
  const count = 1 + Math.ceil(Math.max(...lengths) / 60);
  const slots = await Promise.all(
    Array.from({ length: count }, (_, i) => storage.get(hourKey(hour - i)))
  );
  for (const slot of slots) {
    for (const [timestamp, events] of Object.entries(slot?.minutes || {})) {
      const age = minute - Number(timestamp);
      for (const length of lengths) {
        if (age < 0 || age >= length) continue;
        for (const [name, value] of Object.entries(events)) {
          windows[length][name] += value;
        }
      }
    }
  }
  return windows;
}

function normalizeSource(value) {
  const source = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 32);
  return source || null;
}

function normalizeUserRecord(value) {
  if (typeof value === "number") {
    return { last_seen: value, source: null, started_at: null, rich: false };
  }
  return {
    last_seen: Number(value?.last_seen || 0),
    source: normalizeSource(value?.source),
    started_at: value?.started_at || null,
    rich: Boolean(value?.rich),
  };
}

export class StatsStore {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.pending = Promise.resolve();
  }

  // Serialise read/modify/write even when user hashing yields to another request.
  // Never hold this queue over a remote Telegram call.
  serial(task) {
    const next = this.pending.then(task);
    this.pending = next.catch(() => {});
    return next;
  }

  async readUsers() {
    return (await this.state.storage.get("users")) || {};
  }

  async readCounters() {
    return {
      ...emptyCounters(),
      ...((await this.state.storage.get("counters")) || {}),
    };
  }

  async userKey(userId) {
    const salt = this.env.STATS_SALT || this.env.BOT_TOKEN || "stats";
    return sha256(salt + ":" + String(userId));
  }

  track(body) {
    return this.serial(() => this.record(body));
  }

  async record(body) {
    const event = body?.event;
    if (!Object.hasOwn(emptyCounters(), event)) return { ok: false };
    const storage = this.state.storage;
    const now = Date.now();
    const iso = new Date(now).toISOString();
    const minute = Math.floor(now / MINUTE_MS);
    const hour = Math.floor(minute / 60);
    const slotKey = hourKey(hour);
    const [counters, existing, since, info] = await Promise.all([
      this.readCounters(), storage.get(slotKey), storage.get("since"), storage.get("windowInfo"),
    ]);
    const slot = existing?.hour === hour ? existing : { hour, minutes: {} };
    const events = slot.minutes[minute] ??= {};
    const keys = [event];
    if (event === "updates" && Number.isSafeInteger(body.delivery) && body.delivery > 0) {
      keys.push(body.delivery === 1 ? "unique_updates" : "duplicates");
      if (body.delivery === 5) keys.push("repeat_threshold");
    }
    for (const key of keys) {
      events[key] = (events[key] || 0) + 1;
      counters[key] += 1;
    }

    const windowInfo = info || { trackingSince: iso, lastErrorAt: null };
    if (["errors", "internal_errors", "telegram_errors", "webhook_errors"].includes(event)) {
      windowInfo.lastErrorAt = iso;
    }
    const changes = { counters, [slotKey]: slot, windowInfo };
    if (!since) changes.since = iso;

    if (body.user_id != null) {
      const users = await this.readUsers();
      const key = await this.userKey(body.user_id);
      const record = normalizeUserRecord(users[key]);
      record.last_seen = now;
      if (!record.source) record.source = normalizeSource(body.source);
      if (event === "starts" && !record.started_at) record.started_at = iso;
      if (event === "rich_messages") record.rich = true;
      users[key] = record;
      for (const [id, raw] of Object.entries(users)) {
        if (now - normalizeUserRecord(raw).last_seen > RETENTION_MS) delete users[id];
      }
      changes.users = users;
    }

    await storage.put(changes);
    return { ok: true };
  }

  snapshot() {
    return this.serial(() => this.readSnapshot());
  }

  async readSnapshot() {
    const now = Date.now();
    const storage = this.state.storage;
    const [users, counters, windows, info, monitor, since, menu] = await Promise.all([
      this.readUsers(), this.readCounters(), windowCounts(storage, now, [1440]),
      storage.get("windowInfo"), storage.get("monitor"), storage.get("since"), storage.get("ownerMenu"),
    ]);
    let dau = 0;
    let wau = 0;
    let mau = 0;
    const sources = Object.create(null);

    for (const raw of Object.values(users)) {
      const record = normalizeUserRecord(raw);
      const age = now - record.last_seen;
      if (age <= DAY_MS) dau += 1;
      if (age <= 7 * DAY_MS) wau += 1;
      if (age <= RETENTION_MS) {
        mau += 1;
        if (record.source) {
          const row = sources[record.source] ??= { users: 0, rich_users: 0 };
          row.users += 1;
          if (record.rich) row.rich_users += 1;
        }
      }
    }

    return {
      dau,
      wau,
      mau,
      ...counters,
      sources,
      since: since || null,
      last24h: windows[1440],
      lastErrorAt: info?.lastErrorAt || null,
      trackingSince: info?.trackingSince || null,
      monitor: monitorSummary(monitor),
      menuReady: menuReady(menu, this.env),
    };
  }

  async monitor() {
    // All scheduled calls hit the same global instance, including overlapping ticks.
    if (!this.monitoring) {
      this.monitoring = checkMonitor(this.state.storage, this.env, now =>
        this.serial(() => windowCounts(this.state.storage, now, [5, 15, 60]))
      ).finally(() => { this.monitoring = null; });
    }
    return this.monitoring;
  }

  refreshMenu(force) {
    if (!this.menuJob) {
      this.menuJob = syncOwnerMenu(this.state.storage, this.env, force)
        .finally(() => { this.menuJob = null; });
    }
    return this.menuJob;
  }

  async fetch(request) {
    const action = new URL(request.url).pathname;
    if (action === "/owner-menu" && request.method === "POST") {
      const { force } = await request.json();
      return Response.json({ ready: await this.refreshMenu(force === true) });
    }
    if (action === "/track") {
      const body = await request.json().catch(() => ({}));
      return Response.json(await this.track(body));
    }
    if (action === "/snapshot") return Response.json(await this.snapshot());
    if (action === "/monitor" && request.method === "POST") {
      return Response.json(await this.monitor());
    }
    return new Response("Not found", { status: 404 });
  }
}

function statsStub(namespace) {
  if (!namespace) return null;
  return namespace.get(namespace.idFromName("global-stats"));
}

async function trackStat(namespace, event, userId = null, source = null, delivery = null) {
  try {
    const stub = statsStub(namespace);
    if (!stub) return;
    const response = await stub.fetch("https://stats/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        event,
        user_id: userId,
        delivery,
        source: normalizeSource(source),
      }),
    });
    if (!response.ok) throw new Error("Stats write failed");
  } catch {
    console.error("Stats tracking failed");
  }
}

async function getStats(namespace) {
  const stub = statsStub(namespace);
  if (!stub) return {
    ...emptyCounters(), sources: {}, last24h: emptyCounters(), monitor: monitorSummary(),
    since: null, trackingSince: null, lastErrorAt: null, dau: 0, wau: 0, mau: 0,
  };
  const response = await stub.fetch("https://stats/snapshot");
  if (!response.ok) throw new Error("Stats snapshot failed");
  return response.json();
}

export async function refreshOwnerMenu(env, force = false) {
  try {
    const stub = statsStub(env.STATS);
    if (!stub) return false;
    const response = await stub.fetch("https://stats/owner-menu", {
      method: "POST", body: JSON.stringify({ force }),
    });
    return response.ok && (await response.json()).ready;
  } catch {
    console.warn("Owner menu unavailable");
    return false;
  }
}

async function runMonitor(env) {
  const stub = statsStub(env.STATS);
  if (!stub) return;
  const response = await stub.fetch("https://stats/monitor", { method: "POST" });
  if (!response.ok) throw new Error("Monitoring check failed");
  return response.json();
}

export {
  DAY_MS,
  RETENTION_MS,
  normalizeSource,
  statsStub,
  trackStat,
  getStats,
  runMonitor,
};
