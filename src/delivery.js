import { AsyncLocalStorage } from "node:async_hooks";
import { trackStat } from "./stats-store.js";

const current = new AsyncLocalStorage();
const LEASE_MS = 120_000;
const RETENTION_MS = 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 4;

// Dedicated object names isolate delivery records from users' draft objects.
// All mutations are short storage-only operations inside the DO input gate.
export async function changeDelivery(storage, action, body, now = Date.now()) {
  const record = await storage.get("delivery") || {
    deliveries: 0, attempts: 0, until: 0, done: false, confirmed: [],
  };
  if (action === "claim") {
    record.deliveries++;
    if (!record.done && record.until <= now) {
      if (record.attempts >= MAX_ATTEMPTS) {
        record.done = true;
        record.exhausted = true;
      } else {
        record.attempts++;
        record.lease = crypto.randomUUID();
        record.until = now + LEASE_MS;
      }
    } else {
      await storage.put("delivery", record);
      return { deliveries: record.deliveries, done: record.done, until: record.until };
    }
    await storage.setAlarm(now + RETENTION_MS);
  } else {
    if (!body.lease || record.lease !== body.lease || record.done) {
      throw new Error("Expired delivery lease");
    }
    if (action === "renew") {
      record.until = now + LEASE_MS;
    } else if (action === "confirm") {
      if (!record.confirmed.includes(body.key)) record.confirmed.push(body.key);
      record.until = now + LEASE_MS;
    } else if (action === "finish" || action === "retry") {
      record.done = action === "finish" || record.attempts >= MAX_ATTEMPTS;
      record.exhausted = action === "retry" && record.done;
      record.until = now + (body.delayMs || 0);
      delete record.lease;
    } else {
      throw new Error("Unknown delivery action");
    }
  }
  await storage.put("delivery", record);
  return record;
}

async function mutate(stub, action, body = {}) {
  const result = await stub.fetch("https://delivery/" + action, {
    method: "POST", body: JSON.stringify(body),
  });
  if (!result.ok) throw new Error("Delivery storage unavailable");
  return result.json();
}

export function confirmed(key) {
  return current.getStore()?.confirmed.includes(key) || false;
}

export async function renewLease() {
  const claim = current.getStore();
  if (!claim || claim.until - Date.now() > LEASE_MS / 2) return;
  const state = await mutate(claim.stub, "renew", { lease: claim.lease });
  claim.until = state.until;
}

export async function confirm(key) {
  const claim = current.getStore();
  if (!claim || confirmed(key)) return;
  await mutate(claim.stub, "confirm", { lease: claim.lease, key });
  claim.confirmed.push(key);
}

export async function countOnce(stats, event, user, source) {
  if (confirmed("count:" + event)) return;
  await confirm("count:" + event);
  await trackStat(stats, event, user, source);
}

function later(ms) {
  return new Response("Retry later", {
    status: 503,
    headers: { "Retry-After": String(Math.max(1, Math.ceil(ms / 1000))) },
  });
}

export async function withDelivery(env, update, handle, ctx, onExhausted) {
  const ns = env.DRAFT_SESSIONS;
  const stats = env.STATS;
  const message = update.message;
  const user = message?.from?.id || message?.chat?.id;
  const stub = ns.get(ns.idFromName("delivery:" + update.update_id));
  const claim = await mutate(stub, "claim");
  // The atomic claim supplies the ordinal. Record both counters in one write.
  // Never gate a Telegram reply on the global statistics object.
  if (message) {
    const recorded = trackStat(stats, "updates", user, null, claim.deliveries);
    if (ctx?.waitUntil) ctx.waitUntil(recorded);
    else await recorded;
  } else if (claim.deliveries === 5) {
    await trackStat(stats, "repeat_threshold");
  }
  if (claim.done) return new Response("OK");
  // A concurrent delivery cannot acknowledge the first one's unfinished work.
  if (!claim.lease) return later(claim.until - Date.now());
  const lease = claim.lease;
  return current.run({ ...claim, stub }, async () => {
    try {
      const response = await handle();
      await mutate(stub, "finish", { lease });
      return response;
    } catch (error) {
      await recordFailure(stats, error);
      if (isPermanent(error)) {
        await mutate(stub, "finish", { lease });
        return new Response("OK");
      }
      const delayMs = Math.max(1000 * (2 ** (claim.attempts - 1)),
        Number(error?.telegram?.parameters?.retry_after || 0) * 1000);
      const state = await mutate(stub, "retry", { lease, delayMs });
      if (state.exhausted) {
        console.error("Delivery attempts exhausted");
        // Finish the delivery before the courtesy notice. Never resubmit the
        // document if the notice fails, or send during a Telegram flood wait.
        if (onExhausted && error?.telegram?.error_code !== 429) {
          try {
            await current.run(undefined, onExhausted);
          } catch {
            console.warn("Could not send final document notice");
          }
        }
        return new Response("OK");
      }
      return later(delayMs);
    }
  });
}

export function isPermanent(error) {
  const code = error?.telegram?.error_code;
  return error?.name === "BotOperationError" ||
    (code >= 400 && code < 500 && code !== 429 && code !== 408);
}

export async function recordFailure(stats, error) {
  const code = error?.telegram?.error_code;
  const event = error?.name === "BotOperationError" ? "invalid_documents" :
    code ? "telegram_errors" : "internal_errors";
  console.warn("Bot operation failed", event, code || error?.name || "unknown");
  await trackStat(stats, "errors");
  await trackStat(stats, event);
  if (code === 403) await trackStat(stats, "blocked");
  if (code === 429) await trackStat(stats, "rate_limits");
}
