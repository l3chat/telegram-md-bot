import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { DraftSession, StatsStore } from "../src/index.js";

class Storage {
  map = new Map();
  async get(key) { return structuredClone(this.map.get(key)); }
  async put(key, value) {
    if (typeof key === "string") this.map.set(key, structuredClone(value));
    else for (const [k,v] of Object.entries(key)) this.map.set(k, structuredClone(v));
  }
  async setAlarm(time) { this.alarm = time; }
  async deleteAll() { this.map.clear(); }
  async delete(key) { return this.map.delete(key); }
}

function namespace(Type, env) {
  const instances = new Map();
  return {
    idFromName: name => name,
    get(name) {
      if (!instances.has(name)) {
        const storage = new Storage();
        const instance = new Type({ storage, blockConcurrencyWhile: fn => fn() }, env);
        instances.set(name, { instance, storage, fetch: (url, init) => instance.fetch(new Request(url, init)) });
      }
      return instances.get(name);
    },
  };
}

function fixture(t, respond) {
  const env = { BOT_TOKEN: "test", WEBHOOK_SECRET: "test-secret" };
  env.DRAFT_SESSIONS = namespace(DraftSession, env);
  env.STATS = namespace(StatsStore, env);
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const method = url.split("/").pop();
    calls.push(method);
    return respond?.(method, init, calls) ?? Response.json({ ok: true, result: {} });
  });
  const deliver = (message, id = 100) => worker.fetch(new Request("https://worker.test/", {
    method: "POST",
    headers: { "content-type": "application/json", "X-Telegram-Bot-Api-Secret-Token": "test-secret" },
    body: JSON.stringify({ update_id: id, message: {
      message_id: id, from: { id: 21 }, chat: { id: 21, type: "private" }, ...message,
    } }),
  }), env, {});
  return { env, calls, deliver };
}

const photo = { photo: [{ file_id: "photo", file_unique_id: "photo1" }] };

test("a rejected media receipt preserves the draft and acknowledges the webhook", async t => {
  const { env, calls, deliver } = fixture(t, () =>
    Response.json({ ok: false, error_code: 403, description: "Forbidden" }, { status: 403 })
  );
  assert.equal((await deliver(photo)).status, 200);
  assert.deepEqual(calls, ["sendMessage"]);
  assert.equal((await env.DRAFT_SESSIONS.get("21:21").instance.read()).items.length, 1);
  const stats = await env.STATS.get("global-stats").instance.snapshot();
  assert.equal(stats.errors, 1);
  assert.equal(stats.media, 1);
});

test("redelivering a stored photo counts the delivery without repeating its side effects", async t => {
  const { env, calls, deliver } = fixture(t);
  for (let i = 0; i < 5; i++) assert.equal((await deliver(photo)).status, 200);
  assert.deepEqual(calls, ["sendMessage"]);
  const stats = await env.STATS.get("global-stats").instance.snapshot();
  assert.equal(stats.updates, 5);
  assert.equal(stats.media, 1);
  assert.equal(stats.duplicates, 4);
  assert.equal(stats.unique_updates, 1);
  assert.equal(stats.repeat_threshold, 1);
});

test("in-flight duplicate cannot re-send or complete a pending delivery", async t => {
  let resume, started;
  const waiting = new Promise(resolve => { started = resolve; });
  const result = new Promise(resolve => { resume = resolve; });
  const { calls, deliver } = fixture(t, () => { started(); return result; });
  const pending = deliver(photo);
  await waiting;
  assert.equal((await deliver(photo)).status, 503);
  resume(Response.json({ ok: true, result: {} }));
  assert.equal((await pending).status, 200);
  assert.equal((await deliver(photo)).status, 200);
  assert.equal(calls.length, 1);
});

function clock(t) {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  return ms => { now += ms; };
}
function failure(code, seconds = 0) {
  return Response.json({ ok: false, error_code: code, parameters: { retry_after: seconds } }, { status: code });
}

test("429 defers a multipart delivery and resumes at its first unconfirmed part", async t => {
  const advance = clock(t);
  const parts = [];
  const { env, deliver } = fixture(t, (method, init) => {
    assert.equal(method, "sendRichMessage");
    parts.push(JSON.parse(init.body).rich_message.markdown);
    if (parts.length === 2) return failure(429, 13);
  });
  const doc = { text: "A".repeat(22000) + "\n\n" + "B".repeat(20000) };
  const first = await deliver(doc);
  assert.equal(first.status, 503);
  assert.equal(first.headers.get("Retry-After"), "13");
  advance(12000);
  assert.equal((await deliver(doc)).status, 503);
  assert.equal(parts.length, 2);
  advance(1000);
  assert.equal((await deliver(doc)).status, 200);
  assert.equal(parts.length, 3);
  assert.equal(parts[1], parts[2]);
  assert.notEqual(parts[0], parts[1]);
  const stats = await env.STATS.get("global-stats").instance.snapshot();
  assert.equal(stats.rich_messages, 2);
  assert.equal(stats.rate_limits, 1);
});

test("403 ends delivery without fallback, 5xx has a finite retry budget", async t => {
  const advance = clock(t);
  const { calls, deliver } = fixture(t, (_, __, calls) => failure(calls.length === 1 ? 403 : 502));
  for (const status of [200, 200]) assert.equal((await deliver({ text: "a" })).status, status);
  for (const status of [503, 503, 503, 200, 200]) {
    assert.equal((await deliver({ text: "b" }, 101)).status, status);
    advance(10000);
  }
  assert.deepEqual(calls, Array(5).fill("sendRichMessage"));
});

test("a plain-text fallback resumes at the interrupted chunk", async t => {
  const advance = clock(t);
  const { calls, deliver } = fixture(t, (method, _, calls) => {
    if (method === "sendRichMessage") return failure(400);
    if (calls.length === 3) return failure(500);
  });
  const message = { text: "x".repeat(5000) };
  assert.equal((await deliver(message)).status, 503);
  advance(1100);
  assert.equal((await deliver(message)).status, 200);
  assert.deepEqual(calls, ["sendRichMessage", "sendMessage", "sendMessage", "sendMessage"]);
});

test("abandoned claims can be reclaimed and finished records expire", async t => {
  const advance = clock(t);
  const { env, calls, deliver } = fixture(t);
  const stub = env.DRAFT_SESSIONS.get("delivery:100");
  await stub.fetch("https://delivery/claim", { method: "POST", body: "{}" });
  assert.equal((await deliver(photo)).status, 503);
  advance(121000);
  assert.equal((await deliver(photo)).status, 200);
  assert.equal(calls.length, 1);
  advance(86400001);
  assert.ok(stub.storage.alarm <= Date.now());
  await stub.instance.alarm();
  assert.equal(await stub.storage.get("delivery"), undefined);
});

test("owner commands and detailed stats require matching private sender and chat", async t => {
  const replies = [];
  const { env, deliver } = fixture(t, (method, init) => replies.push(JSON.parse(init.body).text) && Response.json({ ok: true }));
  await deliver({ text: "/security" }, 1);
  env.ADMIN_USER_ID = "21";
  await deliver({ text: "/syncprofile", from: { id: 22 } }, 2);
  await deliver({ text: "/diagnostics", chat: { id: 21, type: "group" } }, 3);
  assert.equal(replies.length, 0);
  await deliver({ text: "/stats", from: { id: 22 } }, 4);
  assert.doesNotMatch(replies[0], /updates|errors|monitor|diagnostics|media/i);
  await deliver({ text: "/stats" }, 5);
  await deliver({ text: "/security" }, 6);
  await deliver({ text: "/diagnostics" }, 7);
  assert.equal(replies.length, 4);
  assert.match(replies[1], /unique updates/);
  assert.match(replies[2], /Webhook secret configured/);
  assert.doesNotMatch(replies[2], /Pending updates|unique updates/);
  assert.match(replies[3], /Pending updates/);
  assert.doesNotMatch(replies[3], /Webhook secret configured|unique updates/);
  for (const reply of replies.slice(1)) {
    assert.ok(!reply.includes(env.WEBHOOK_SECRET));
  }
});

test("reject unauthenticated, malformed and oversized webhook requests before processing", async t => {
  const { env, calls } = fixture(t);
  const post = (body, secret = "test-secret") => worker.fetch(new Request("https://test/", {
    method: "POST", headers: { "X-Telegram-Bot-Api-Secret-Token": secret }, body,
  }), env, {});
  assert.equal((await post("{}", "wrong")).status, 403);
  assert.equal((await post("{")).status, 400);
  assert.equal((await post("{}")).status, 400);
  assert.equal((await post("x".repeat(1048577))).status, 413);
  delete env.WEBHOOK_SECRET;
  assert.equal((await post("{}")).status, 503);
  assert.equal(calls.length, 0);
});

test("public health redacts Telegram diagnostics and scheduled checks retain only aggregates", async t => {
  const { env } = fixture(t, () => Response.json({ ok: true, result: {
    url: "https://private.invalid/", pending_update_count: 7, last_error_message: "sensitive",
  } }));
  for (const path of ["telegram", "webhook"]) {
    const res = await worker.fetch(new Request("https://test/health/" + path), env, {});
    assert.deepEqual(await res.json(), { ok: true });
  }
  let pending;
  worker.scheduled({}, env, { waitUntil: p => { pending = p; } });
  const result = await pending;
  assert.equal(result.pending, 7);
  assert.doesNotMatch(JSON.stringify(result), /private|sensitive/);
});

test("ZIP throttling and oversized Markdown stop before download", async t => {
  const { env, calls, deliver } = fixture(t);
  env.ZIP_RATE_LIMITER = { limit: async () => ({ success: false }) };
  await deliver({ document: { file_name: "test.zip", file_id: "z" } });
  await deliver({ document: { file_name: "test.md", file_id: "m", file_size: 1048577 } }, 101);
  assert.deepEqual(calls, ["sendMessage", "sendMessage"]);
  const stats = await env.STATS.get("global-stats").instance.snapshot();
  assert.equal(stats.rejected, 1);
  assert.equal(stats.invalid_documents, 1);
});

test("ping replies while statistics storage is stalled and still counts once", async t => {
  const { env, calls } = fixture(t);
  const stats = env.STATS.get("global-stats");
  const original = stats.fetch;
  let resume;
  const gate = new Promise(resolve => { resume = resolve; });
  let writes = 0;
  stats.fetch = async (...args) => { writes++; await gate; return original(...args); };
  const background = [];
  const ctx = { waitUntil: p => background.push(p) };
  const post = () => worker.fetch(new Request("https://worker.test/", {
    method: "POST",
    headers: { "X-Telegram-Bot-Api-Secret-Token": env.WEBHOOK_SECRET },
    body: JSON.stringify({ update_id: 555, message: { text: "/ping", chat: { id: 21 }, from: { id: 21 } } }),
  }), env, ctx);
  const timer = setTimeout(resume, 2000);
  try {
    assert.equal((await post()).status, 200);
    assert.deepEqual(calls, ["sendMessage"]);
    assert.equal(background.length, 1);
    assert.equal(writes, 1);
  } finally {
    clearTimeout(timer);
    resume();
    await Promise.all(background);
  }
  await post();
  await Promise.all(background);
  const counts = await stats.instance.snapshot();
  assert.equal(counts.unique_updates, 1);
  assert.equal(counts.duplicates, 1);
  assert.equal(counts.last24h.updates, 2);
  assert.equal(calls.length, 1);
});

test("details is private, with structured headings and readable counters", async t => {
  let payload;
  const { env, deliver } = fixture(t, (_, init) => { payload = JSON.parse(init.body); });
  await deliver({ text: "/details" });
  assert.match(payload.text, /owner.*stats/);
  assert.doesNotMatch(payload.text, /updates|webhook|queue/i);
  await deliver({ text: "/details", from: { id: 21, language_code: "ru" } }, 102);
  assert.match(payload.text, /владельцу/);
  env.ADMIN_USER_ID = "21";
  await deliver({ text: "/details" }, 101);
  const { text, entities } = payload;
  assert.match(text, /unique updates: 3 \/ 3/);
  assert.equal(entities[0].type, "bold");
  assert.ok(entities.some(e => e.type === "code" && text.slice(e.offset, e.offset + e.length) === "3 / 3"));
  assert.ok(entities.every(e => e.length > 0 && e.offset + e.length <= text.length));
});

test("scheduled menu sync is scoped, deduplicated and reflected in Russian diagnostics", async t => {
  const payloads = [];
  const { env, deliver } = fixture(t, (method, init) => {
    payloads.push([method, JSON.parse(init.body)]);
    if (method === "getWebhookInfo") return Response.json({ ok: true, result: { url: "https://local.test", pending_update_count: 7 } });
  });
  env.ADMIN_USER_ID = "21";
  const tick = () => {
    let pending;
    worker.scheduled({}, env, { waitUntil: p => { pending = p; } });
    return pending;
  };
  await Promise.all([tick(), tick()]);
  assert.equal(payloads.filter(([method]) => method === "setMyCommands").length, 6);
  assert.ok(payloads.every(([m,p]) => m === "getWebhookInfo" || p.scope.chat_id === 21));
  for (const [i,text] of ["/details", "/diagnostics", "/security"].entries()) {
    await deliver({ text, from: { id: 21, language_code: "ru" } }, 500 + i);
  }
  const [detail, diag, security] = payloads.slice(-3).map(([,p]) => p.text);
  assert.match(detail, /Уникальные обновления/);
  assert.match(diag, /Очередь Telegram: 7/);
  assert.match(diag, /Меню владельца: да/);
  assert.match(security, /Уведомления: нет/);
  assert.doesNotMatch(JSON.stringify(await env.STATS.get("global-stats").instance.snapshot()), /ownerMenu|chat_id/);
});

test("owner help is private even if the same sender requests it in a group", async t => {
  const texts = [];
  const { env, deliver } = fixture(t, (method, init) => {
    if (method === "sendRichMessage") texts.push(JSON.parse(init.body).rich_message.markdown);
  });
  env.ADMIN_USER_ID = "21";
  await deliver({ text: "/help ru" });
  await deliver({ text: "/help ru", chat: { id: -22, type: "group" } }, 101);
  await deliver({ text: "/help ru", from: { id: 33 }, chat: { id: 33, type: "private" } }, 102);
  assert.match(texts[0], /\/security.*Защита/);
  assert.doesNotMatch(texts[1], /\/security/);
  assert.doesNotMatch(texts[2], /\/security/);
});

const sampleFile = { document: { file_name: "input.md", mime_type: "text/markdown", file_id: "md" } };
const fileInfo = () => Response.json({ ok: true, result: { file_path: "documents/input.md" } });

test("UTF-8 Markdown download uses a compatible redirect mode and sends once", async t => {
  const text = "# Заголовок\r\n\r\n" + "Абзац с **текстом**.\r\n".repeat(220);
  let result;
  const { calls, deliver } = fixture(t, (method, init) => {
    if (method === "getFile") return fileInfo();
    if (method === "input.md") {
      assert.equal(init.redirect, "manual");
      return new Response(text);
    }
    if (method === "sendRichMessage") result = JSON.parse(init.body).rich_message.markdown;
  });
  assert.equal((await deliver(sampleFile)).status, 200);
  assert.equal((await deliver(sampleFile)).status, 200);
  assert.deepEqual(calls, ["getFile", "input.md", "sendRichMessage"]);
  assert.ok(result.includes("Заголовок"));
  assert.equal(result.match(/Абзац/g).length, 220);
});

test("do not follow a Telegram file redirect or treat its body as Markdown", async t => {
  const { calls, deliver } = fixture(t, method => {
    if (method === "getFile") return fileInfo();
    if (method === "input.md") return new Response("ignore", { status: 302, headers: { location: "https://example.invalid/" } });
  });
  assert.equal((await deliver(sampleFile)).status, 200);
  assert.deepEqual(calls, ["getFile", "input.md", "sendMessage"]);
});

test("empty Markdown receives a readable error instead of silence", async t => {
  const { calls, deliver } = fixture(t, method => {
    if (method === "getFile") return fileInfo();
    if (method === "input.md") return new Response(" \r\n");
  });
  assert.equal((await deliver(sampleFile)).status, 200);
  assert.deepEqual(calls, ["getFile", "input.md", "sendMessage"]);
});

test("four failed downloads trigger a single final notice even if it fails", async t => {
  const advance = clock(t);
  let notice;
  const { env, calls, deliver } = fixture(t, (method, init) => {
    if (method === "getFile") return fileInfo();
    if (method === "input.md") throw new TypeError("synthetic download failure");
    notice = JSON.parse(init.body).text;
    return failure(503);
  });
  for (const status of [503,503,503,200,200]) {
    assert.equal((await deliver({ ...sampleFile, from: { id: 21, language_code: "ru" } })).status, status);
    advance(10000);
  }
  assert.equal(calls.filter(x => x === "sendMessage").length, 1);
  assert.match(notice, /нескольких попыток/);
  const stats = await env.STATS.get("global-stats").instance.snapshot();
  assert.equal(stats.internal_errors, 4);
  assert.equal(stats.unique_updates, 1);
});

test("file retry exhaustion never sends a notice during a flood wait", async t => {
  const advance = clock(t);
  const { calls, deliver } = fixture(t, () => failure(429, 5));
  for (const status of [503,503,503,200]) {
    assert.equal((await deliver(sampleFile)).status, status);
    advance(10000);
  }
  assert.deepEqual(calls, Array(4).fill("getFile"));
});
