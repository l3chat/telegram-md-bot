import { test } from "node:test";
import assert from "node:assert/strict";
import { DraftSession, clearDraftSession, TTL_MS } from "../src/draft-session.js";

const success = () => Response.json({ ok: true, result: { message_id: 42 } });
function fail(code, retryAfter = 0) {
  return Response.json({
    ok: false, error_code: code, description: "private details",
    parameters: { retry_after: retryAfter },
  }, { status: code });
}

async function fixture(t, respond, markdown = "Album") {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const values = new Map();
  const storage = {
    async get(key) { return structuredClone(values.get(key)); },
    async put(key, value) { values.set(key, structuredClone(value)); },
    async delete(key) { values.delete(key); },
    async deleteAll() { values.clear(); },
    async setAlarm(time) { storage.deadline = time; },
  };
  const state = { storage, blockConcurrencyWhile: task => task() };
  const env = { BOT_TOKEN: "mock" };
  const draft = new DraftSession(state, env);
  const stub = { fetch: (url, init) => draft.fetch(new Request(url, init)) };

  async function prepare(revision, text) {
    await draft.write({ items: [], revision, markdown: text, media_group_id: "group" });
    await draft.scheduleAlbum({ chat_id: 21, user_id: 21, revision, media_group_id: "group" });
  }
  await prepare(1, markdown);
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ method: url.split("/").pop(), body: JSON.parse(init.body) });
    return respond?.(calls.length) ?? success();
  });
  async function fire(instance = draft) {
    now = storage.deadline;
    storage.deadline = null;
    await instance.alarm();
  }
  return { calls, draft, env, fire, prepare, state, storage, stub };
}

test("album respects retry_after and resumes at the first unconfirmed part after restart", async t => {
  const { calls, draft, env, fire, state, storage } = await fixture(
    t, n => n === 2 ? fail(429, 17) : success(), "a".repeat(30000) + "\n\nLast part"
  );
  await fire();
  assert.equal((await storage.get("album_finalize")).nextPart, 1);
  assert.equal(storage.deadline, Date.now() + 17000);
  await draft.alarm();
  assert.equal(calls.length, 2);
  await fire(new DraftSession(state, env));
  assert.deepEqual(calls.map(c => c.body.rich_message.markdown.length), [30000, 9, 9]);
  assert.equal(await storage.get("session"), undefined);
  assert.equal(await storage.get("album_finalize"), undefined);
});

test("permanent rejection keeps the album without resending or persisting Telegram errors", async t => {
  const { calls, draft, fire, storage } = await fixture(t, () => fail(403));
  await fire();
  assert.equal(await storage.get("album_finalize"), undefined);
  assert.equal(await storage.get("album_error"), undefined);
  await draft.alarm();
  assert.equal(calls.length, 1);
  assert.equal((await draft.read()).markdown, "Album");
  await fire();
  assert.equal(await storage.get("session"), undefined);
});

test("temporary album errors back off and stop after four attempts", async t => {
  const { calls, draft, fire, storage } = await fixture(t, () => fail(502));
  for (const delay of [1000, 2000, 4000]) {
    await fire();
    assert.equal(storage.deadline - Date.now(), delay);
  }
  await fire();
  assert.equal(calls.length, 4);
  assert.equal(await storage.get("album_finalize"), undefined);
  assert.equal((await draft.read()).markdown, "Album");
  assert.ok(storage.deadline - Date.now() <= TTL_MS);
});

test("a replacement album survives late confirmation, scheduling and cleanup of an older revision", async t => {
  const { calls, draft, fire, prepare, stub, storage } = await fixture(t, async n => {
    if (n === 1) await prepare(2, "New album");
    return success();
  }, "a".repeat(35000));
  await fire();
  assert.equal(calls.length, 1);
  await draft.scheduleAlbum({ revision: 1 });
  await clearDraftSession(stub, 1);
  assert.equal((await draft.read()).markdown, "New album");
  assert.equal((await storage.get("album_finalize")).revision, 2);
  await fire();
  assert.equal(calls[1].body.rich_message.markdown, "New album");
  await prepare(3, "To clear");
  await clearDraftSession(stub, 3);
  assert.equal(await storage.get("session"), undefined);
});

test("album buttons cover chat and topic and an edit failure never resends the album", async t => {
  const { calls, env, fire, storage } = await fixture(t, n => n === 2 ? fail(503) : success());
  env.SHARES = { idFromName: name => name, get: () => ({ fetch: async () => success() }) };
  await fire();
  assert.deepEqual(calls.map(c => c.method), ["sendRichMessage", "editMessageReplyMarkup"]);
  const buttons = calls[1].body.reply_markup.inline_keyboard.flat();
  assert.equal(buttons.length, 2);
  assert.match(buttons[0].switch_inline_query_chosen_chat.query, /^share_/);
  assert.match(buttons[1].callback_data, /^topic_/);
  assert.equal(await storage.get("album_finalize"), undefined);
});
