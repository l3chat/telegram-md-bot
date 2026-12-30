import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { DraftSession } from "../src/index.js";
import { ShareStore, savePreparedShare } from "../src/share-store.js";

class MemoryStorage {
  constructor() { this.map = new Map(); }
  async get(key) { return this.map.get(key); }
  async put(key, value) { this.map.set(key, value); }
  async deleteAll() { this.map.clear(); }
  async setAlarm() {}
}

test("ShareStore saves and returns a prepared Rich Message", async () => {
  const storage = new MemoryStorage();
  const store = new ShareStore({ storage }, { BOT_TOKEN: "test-token" });

  await store.put({
    owner_hash: "abc",
    rich_message: { markdown: "# Hello" },
    title: "Send this Rich Message",
    description: "Tap to send",
  });

  const saved = await store.get();
  assert.equal(saved.owner_hash, "abc");
  assert.deepEqual(saved.rich_message, { markdown: "# Hello" });
  assert.equal(saved.title, "Send this Rich Message");
});

test("ShareStore expires all prepared data on alarm", async () => {
  const storage = new MemoryStorage();
  const store = new ShareStore({ storage }, { BOT_TOKEN: "test-token" });

  await store.put({
    owner_hash: "abc",
    rich_message: { markdown: "Hello" },
  });
  await store.alarm();

  assert.equal(await store.get(), null);
});

test("topic button returns a copyable inline query for the owner's Rich Message", async (t) => {
  const store = new ShareStore({ storage: new MemoryStorage() }, {});
  const shares = {
    idFromName: (name) => name,
    get: () => ({ fetch: (url, init) => store.fetch(new Request(url, init)) }),
  };
  const env = { BOT_TOKEN: "test-token", SHARES: shares, WEBHOOK_SECRET: "test" };
  const deliveries = new Map();
  env.DRAFT_SESSIONS = {
    idFromName: name => name,
    get(name) {
      if (!deliveries.has(name)) {
        const session = new DraftSession({
          storage: new MemoryStorage(), blockConcurrencyWhile: fn => fn(),
        }, env);
        deliveries.set(name, { fetch: (url, init) => session.fetch(new Request(url, init)) });
      }
      return deliveries.get(name);
    },
  };
  let updateId = 0;
  const from = { id: 42, language_code: "ru" };
  const richMessage = {
    markdown: "# Hello\n\n![](tg://photo?id=diagram)",
    media: [{ id: "diagram", media: { type: "photo", media: "photo-file-id" } }],
  };
  const token = await savePreparedShare(shares, env, from.id, richMessage);
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ method: url.split("/").pop(), payload: JSON.parse(init.body) });
    return Response.json({ ok: true, result: true });
  });
  async function deliver(update) {
    const request = new Request("https://worker.test/", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Telegram-Bot-Api-Secret-Token": "test" },
      body: JSON.stringify({ ...update, update_id: ++updateId }),
    });
    const response = await worker.fetch(request, env, {});
    assert.equal(response.status, 200);
  }

  const callback = {
    id: "click",
    from,
    message: { chat: { id: 42 } },
    data: "topic_" + token,
  };
  await deliver({ callback_query: callback });
  assert.deepEqual(calls.map(call => call.method), ["answerCallbackQuery", "sendMessage"]);
  const reply = calls[1].payload;
  assert.equal(reply.chat_id, 42);
  const command = reply.reply_markup.inline_keyboard[0][0].copy_text.text;
  assert.equal(command, "@tgMdFormatter_bot share_" + token);
  assert.ok(reply.text.includes(command));

  await deliver({ inline_query: { id: "query", from, query: command.split(" ")[1] } });
  assert.equal(calls[2].method, "answerInlineQuery");
  assert.deepEqual(calls[2].payload.results[0].input_message_content.rich_message, richMessage);

  await deliver({ callback_query: { ...callback, from: { id: 99 } } });
  await store.alarm();
  await deliver({ callback_query: callback });
  assert.equal(calls.length, 5);
  for (const call of calls.slice(3)) {
    assert.equal(call.method, "answerCallbackQuery");
    assert.equal(call.payload.show_alert, true);
  }
});
