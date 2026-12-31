import { test } from "node:test";
import assert from "node:assert/strict";
import { publicBotConfig, PUBLIC_LOCALES } from "../src/bot-profile.js";
import { ownerCommands, menuReady, syncOwnerMenu } from "../src/owner-menu.js";
import { operationalReport } from "../src/admin.js";

function fixture(t) {
  const values = new Map();
  const storage = {
    get: key => structuredClone(values.get(key)),
    put: (key, value) => values.set(key, structuredClone(value)),
    delete: key => values.delete(key),
  };
  const env = { ADMIN_USER_ID: "123", BOT_TOKEN: "mock" };
  const calls = [];
  const api = { env, storage, calls };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ method: url.split("/").pop(), ...JSON.parse(init.body) });
    if (calls.length === api.failAt) {
      return Response.json({ ok: false, parameters: { retry_after: 350 } }, { status: 429 });
    }
    return Response.json({ ok: true, result: true });
  });
  return api;
}

test("all owner menus include public commands without changing global scopes", async t => {
  const { storage, env, calls } = fixture(t);
  for (const locale of PUBLIC_LOCALES) {
    const commands = ownerCommands(locale);
    assert.deepEqual(commands.slice(5), publicBotConfig(locale).commands);
    assert.equal(new Set(commands.map(c => c.command)).size, 14);
    assert.ok(commands.every(c => c.description.length > 0 && c.description.length <= 256));
    assert.ok(!publicBotConfig(locale).commands.some(c => c.command === "security"));
  }
  assert.ok(await syncOwnerMenu(storage, env));
  assert.ok(await syncOwnerMenu(storage, env));
  assert.deepEqual(calls.map(c => c.language_code), [undefined, ...PUBLIC_LOCALES]);
  for (const call of calls) {
    assert.equal(call.method, "setMyCommands");
    assert.deepEqual(call.scope, { type: "chat", chat_id: 123 });
  }
  assert.ok(menuReady(storage.get("ownerMenu"), env));
  await syncOwnerMenu(storage, env, true);
  assert.equal(calls.length, 12);
});

test("rotation removes every prior scope and invalid IDs cannot create group menus", async t => {
  const { storage, env, calls } = fixture(t);
  await syncOwnerMenu(storage, env);
  env.ADMIN_USER_ID = "456";
  await syncOwnerMenu(storage, env);
  assert.equal(calls.length, 18);
  assert.ok(calls.slice(6,12).every(c => c.method === "deleteMyCommands" && c.scope.chat_id === 123));
  assert.ok(calls.slice(12).every(c => c.method === "setMyCommands" && c.scope.chat_id === 456));
  env.ADMIN_USER_ID = "-100";
  await syncOwnerMenu(storage, env);
  assert.equal(storage.get("ownerMenu"), undefined);
  assert.equal(calls.length, 24);
  assert.ok(calls.every(c => c.scope.chat_id > 0));
});

test("rate limits defer a partial menu and resume at the failed language", async t => {
  const api = fixture(t);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  api.failAt = 3;
  const refresh = () => syncOwnerMenu(api.storage, api.env);
  assert.equal(await refresh(), false);
  now += 300000;
  assert.equal(await refresh(), false);
  assert.equal(api.calls.length, 3);
  now += 50000;
  assert.equal(await refresh(), true);
  assert.equal(api.calls.length, 7);
  assert.equal(api.calls[2].language_code, api.calls[3].language_code);
});

test("owner reports distinguish missing and stale monitoring and never print secrets", () => {
  const env = { WEBHOOK_SECRET: "private-webhook", ADMIN_USER_ID: "123456789" };
  const stats = { monitor: { alerts: [] }, last24h: {} };
  const render = (kind, locale) => operationalReport(stats, env, "test", kind, locale);
  assert.match(render("security", "ru"), /Нет данных мониторинга/);
  stats.monitor.checkedAt = new Date(Date.now() - 720000).toISOString();
  assert.match(render("security", "ru"), /Проверка просрочена/);
  assert.doesNotMatch(render("security", "ru"), /Нет активных предупреждений/);
  for (const locale of PUBLIC_LOCALES) {
    const reports = ["details", "diagnostics", "security"].map(kind => render(kind, locale));
    assert.equal(new Set(reports).size, 3);
    for (const report of reports) assert.doesNotMatch(report, /private-webhook|123456789/);
  }
});
