import { test } from "node:test";
import assert from "node:assert/strict";
import { StatsStore, runMonitor, getStats } from "../src/stats-store.js";

const MINUTE = 60_000;

function setup(t, config = {}) {
  const values = new Map();
  const storage = {
    async get(key) { return structuredClone(values.get(key)); },
    async put(key, value) {
      const pairs = typeof key === "string" ? [[key, value]] : Object.entries(key);
      for (const [k, v] of pairs) values.set(k, structuredClone(v));
    },
  };
  const env = {
    BOT_TOKEN: "mock",
    STATS: {
      idFromName: name => name,
      get: () => ({ fetch: (url, init) => store.fetch(new Request(url, init)) }),
    },
    ...config,
  };
  const store = new StatsStore({ storage }, env);
  const api = {
    now: Date.parse("2026-12-30T10:00:00Z"),
    webhook: { url: "https://private.test", pending_update_count: 0 },
    sends: [],
    checks: 0,
    advance(minutes) { this.now += minutes * MINUTE; },
    tick: () => runMonitor(env),
    stats: () => getStats(env.STATS),
    async record(event, n = 1) {
      for (let i = 0; i < n; i++) await store.track({ event });
    },
  };
  t.mock.method(Date, "now", () => api.now);
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.endsWith("/getWebhookInfo")) {
      api.checks++;
      if (api.offline) throw new Error("offline");
      return Response.json({ ok: true, result: api.webhook });
    }
    assert.ok(url.endsWith("/sendMessage"));
    api.sends.push(JSON.parse(init.body));
    return Response.json({ ok: !api.sendFailed });
  });
  return api;
}

const enabled = { ADMIN_USER_ID: "44", MONITOR_ALERTS: "true" };

test("monitor requires sustained queue pressure, coalesces ticks and reports recovery once", async t => {
  const api = setup(t, enabled);
  api.webhook.pending_update_count = 11;
  assert.deepEqual((await api.tick()).alerts, []);
  api.advance(5);
  await Promise.all([api.tick(), api.tick()]);
  assert.equal(api.checks, 2);
  assert.equal(api.sends.length, 1);
  assert.equal(api.sends[0].chat_id, "44");
  assert.match(api.sends[0].text, /backlog/);
  api.advance(5);
  await api.tick();
  assert.equal(api.sends.length, 1);
  api.webhook.pending_update_count = 0;
  api.advance(5);
  await api.tick();
  api.advance(5);
  await api.tick();
  assert.equal(api.sends.length, 2);
  assert.match(api.sends[1].text, /within limits/);
  const { monitor } = await api.stats();
  assert.equal(monitor.pending, 0);
  assert.deepEqual(monitor.alerts, []);
  assert.ok(monitor.lastNotifiedAt);
});

test("monitor redacts private Telegram data and detects new webhook failures", async t => {
  const api = setup(t);
  api.webhook.last_error_message = "500 private details";
  api.webhook.last_error_date = api.now / 1000;
  await api.tick();
  api.advance(5);
  api.webhook.last_error_date = api.now / 1000;
  const report = await api.tick();
  assert.deepEqual(report.alerts, ["webhook_errors"]);
  assert.doesNotMatch(JSON.stringify(await api.stats()), /private/);
  api.advance(5);
  api.offline = true;
  assert.deepEqual((await api.tick()).alerts, ["telegram_unavailable"]);
  assert.equal(api.sends.length, 0);
});

test("monitor enforces thresholds, expires activity and throttles a failed send", async t => {
  const api = setup(t, enabled);
  t.mock.method(console, "error", () => {});
  await api.record("updates", 20);
  await api.record("duplicates", 4);
  await api.record("media", 100);
  await api.record("internal_errors", 2);
  assert.deepEqual((await api.tick()).alerts, []);
  api.advance(1);
  await api.record("media");
  await api.record("duplicates");
  await api.record("internal_errors");
  await api.record("webhook_errors", 3);
  await api.record("repeat_threshold");
  api.sendFailed = true;
  const report = await api.tick();
  assert.deepEqual(report.alerts.sort(), [
    "high_duplicate_rate", "internal_errors", "media_spike", "repeated_update", "webhook_errors",
  ]);
  assert.equal(api.sends.length, 1);
  assert.equal(report.lastNotifiedAt, null);
  api.sendFailed = false;
  api.advance(5);
  assert.ok(!(await api.tick()).alerts.includes("internal_errors"));
  assert.equal(api.sends.length, 1);
  api.advance(25);
  assert.deepEqual((await api.tick()).alerts, ["media_spike"]);
  assert.equal(api.sends.length, 2);
  api.advance(30);
  assert.deepEqual((await api.tick()).alerts, []);
  assert.equal(api.sends.length, 3);
});

for (const config of [
  { ADMIN_USER_ID: "44" },
  { ...enabled, ADMIN_CHAT_ID: "-123" },
  { ...enabled, ADMIN_USER_ID: "0" },
]) {
  test("monitor does not send without private admin opt-in " + JSON.stringify(config), async t => {
    const api = setup(t, config);
    api.webhook.url = "";
    assert.deepEqual((await api.tick()).alerts, ["webhook_unset"]);
    assert.equal(api.sends.length, 0);
  });
}
