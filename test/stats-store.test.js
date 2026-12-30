import { test } from "node:test";
import assert from "node:assert/strict";
import { StatsStore } from "../src/stats-store.js";

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  async get(key) {
    return this.map.get(key);
  }
  async put(key, value) {
    if (typeof key === "object" && value === undefined) {
      for (const [k, v] of Object.entries(key)) this.map.set(k, v);
      return;
    }
    this.map.set(key, value);
  }
}

test("StatsStore counts active users and aggregate events", async () => {
  const storage = new MemoryStorage();
  const store = new StatsStore(
    { storage },
    { STATS_SALT: "test-salt" }
  );

  await store.track({ event: "updates", user_id: 1001 });
  await store.track({ event: "updates", user_id: 1001 });
  await store.track({ event: "updates", user_id: 1002 });
  await store.track({ event: "media", user_id: null });
  await store.track({ event: "rich_messages", user_id: null });
  await store.track({ event: "errors", user_id: null });

  const stats = await store.snapshot();

  assert.equal(stats.dau, 2);
  assert.equal(stats.wau, 2);
  assert.equal(stats.mau, 2);
  assert.equal(stats.updates, 3);
  assert.equal(stats.media, 1);
  assert.equal(stats.rich_messages, 1);
  assert.equal(stats.errors, 1);

  const users = await storage.get("users");
  const keys = Object.keys(users);
  assert.equal(keys.length, 2);
  assert.ok(keys.every((key) => !key.includes("1001") && !key.includes("1002")));
});


test("StatsStore attributes referral conversion without raw user ids", async () => {
  const storage = new MemoryStorage();
  const store = new StatsStore(
    { storage },
    { STATS_SALT: "test-salt" }
  );

  await store.track({ event: "starts", user_id: 2001, source: "website" });
  await store.track({ event: "updates", user_id: 2001 });
  await store.track({ event: "rich_messages", user_id: 2001 });
  await store.track({ event: "starts", user_id: 2002, source: "share" });

  const snapshot = await store.snapshot();

  assert.equal(snapshot.starts, 2);
  assert.deepEqual(snapshot.sources.website, {
    users: 1,
    rich_users: 1,
  });
  assert.deepEqual(snapshot.sources.share, {
    users: 1,
    rich_users: 0,
  });
});

test("rolling counters preserve legacy totals and ignore stale slots", async t => {
  const storage = new MemoryStorage();
  const since = "2026-10-09T00:00:00.000Z";
  const start = Date.parse("2026-12-30T10:00:00Z");
  let now = start;
  t.mock.method(Date, "now", () => now);
  await storage.put({ counters: { updates: 964, media: 627, errors: 4 }, since });
  const store = new StatsStore({ storage }, { STATS_SALT: "test-salt" });
  await store.track({ event: "updates", user_id: 123 });
  await store.track({ event: "media" });
  now += 60_000;
  await store.track({ event: "internal_errors" });
  let stats = await store.snapshot();
  assert.equal(stats.since, since);
  assert.equal(stats.trackingSince, new Date(start).toISOString());
  assert.equal(stats.lastErrorAt, new Date(now).toISOString());
  assert.equal(stats.updates, 965);
  assert.equal(stats.media, 628);
  assert.equal(stats.errors, 4);
  assert.equal(stats.last24h.updates, 1);
  assert.equal(stats.last24h.media, 1);

  now = start + 24 * 60 * 60_000;
  stats = await store.snapshot();
  assert.equal(stats.last24h.updates, 0);
  assert.equal(stats.last24h.internal_errors, 1);
  now += 60 * 60_000;
  await store.track({ event: "zip" });
  stats = await store.snapshot();
  assert.equal(stats.last24h.zip, 1);
  assert.equal(stats.last24h.internal_errors, 0);
  assert.equal(stats.media, 628);
});

test("concurrent telemetry keeps every increment and isolates arbitrary referral names", async () => {
  const store = new StatsStore({ storage: new MemoryStorage() }, { STATS_SALT: "test" });
  await Promise.all(Array.from({ length: 60 }, (_, i) =>
    store.track({ event: "updates", user_id: 100 + i % 2, source: i % 2 ? "__proto__" : "constructor" })
  ));
  const stats = await store.snapshot();
  assert.equal(stats.updates, 60);
  assert.equal(stats.last24h.updates, 60);
  assert.equal(stats.dau, 2);
  assert.equal(stats.sources.__proto__.users, 1);
  assert.equal(stats.sources.constructor.users, 1);
  assert.equal(Object.prototype.users, undefined);
});
