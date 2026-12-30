import { changeDelivery, isPermanent, recordFailure } from "./delivery.js";
import {
  emptyMediaSession,
  addMediaToSession,
  setPendingMarkdown,
  touchSession,
} from "./media.js";
import { finalizeAlbumDraft } from "./album-finalizer.js";

const TTL_MS = 24 * 60 * 60 * 1000;
const ALBUM_QUIET_MS = 2000;

export class DraftSession {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async read() {
    const stored = await this.state.storage.get("session");
    if (!stored || !Array.isArray(stored.items)) return emptyMediaSession();
    return {
      ...emptyMediaSession(),
      ...stored,
      items: stored.items,
    };
  }

  async write(session) {
    const expiresAt = Date.now() + TTL_MS;
    await this.state.storage.put("session", { ...session, expiresAt });
    await this.state.storage.setAlarm(expiresAt);
    return session;
  }

  async clear(revision) {
    if (revision !== undefined) {
      const current = await this.read();
      if (current.revision !== revision) return current;
    }
    await this.state.storage.deleteAll();
    return emptyMediaSession();
  }

  async scheduleAlbum(meta) {
    const session = await this.read();
    if (session.revision !== meta.revision) return { ok: false };
    const previous = await this.state.storage.get("album_finalize");
    if (previous && previous.revision === meta.revision) {
      await this.state.storage.setAlarm(previous.nextAt || Date.now() + ALBUM_QUIET_MS);
      return { ok: true };
    }

    const nextAt = Date.now() + ALBUM_QUIET_MS;
    await this.state.storage.put("album_finalize", {
      ...meta, id: crypto.randomUUID(), nextAt, nextPart: 0, attempts: 0,
    });
    await this.state.storage.setAlarm(nextAt);
    return { ok: true };
  }

  // Never hold the input gate during Telegram I/O. Recheck both the scheduled
  // job and the draft on every checkpoint, including final cleanup.
  async updateAlbum(job, change) {
    return this.state.blockConcurrencyWhile(async () => {
      const current = await this.state.storage.get("album_finalize");
      if (!current || current.id !== job.id) return false;
      const session = await this.read();
      if (session.revision !== job.revision) return false;
      await change();
      return true;
    });
  }

  async alarm() {
    const storage = this.state.storage;
    const job = await storage.get("album_finalize");
    const session = await this.read();
    const now = Date.now();
    if (!job) {
      // Delivery records occupy their own objects and have independent alarms.
      const expiresAt = session.expiresAt || await storage.getAlarm?.();
      if (expiresAt > now) await storage.setAlarm(expiresAt);
      else await storage.deleteAll();
      return;
    }
    if (!session.markdown || job.revision !== session.revision ||
        (job.media_group_id && session.media_group_id !== job.media_group_id)) {
      await storage.delete("album_finalize");
      await storage.setAlarm(session.expiresAt || now + TTL_MS);
      return;
    }
    if (session.expiresAt && session.expiresAt <= now) {
      await storage.deleteAll();
      return;
    }
    if (job.nextAt > now) {
      await storage.setAlarm(job.nextAt);
      return;
    }

    const retainDraft = async () => {
      await storage.delete("album_finalize");
      await storage.setAlarm(session.expiresAt || Date.now() + TTL_MS);
    };
    if (job.attempts >= 4) {
      await retainDraft();
      return;
    }
    job.attempts = (job.attempts || 0) + 1;
    await storage.put("album_finalize", job);

    const checkpoint = async nextPart => this.updateAlbum(job, async () => {
      job.nextPart = nextPart;
      await storage.put("album_finalize", job);
    });

    try {
      const sent = await finalizeAlbumDraft(this.env, session, job, checkpoint);
      if (sent) await this.updateAlbum(job, () => storage.deleteAll());
    } catch (error) {
      await recordFailure(this.env.STATS, error);
      await this.updateAlbum(job, async () => {
        if (isPermanent(error) || job.attempts >= 4) {
          await retainDraft();
          return;
        }
        const wait = Math.max(2 ** (job.attempts - 1),
          Number(error?.telegram?.parameters?.retry_after) || 0);
        job.nextAt = Date.now() + wait * 1000;
        if (job.nextAt >= (session.expiresAt || now + TTL_MS)) {
          await retainDraft();
          return;
        }
        await storage.put("album_finalize", job);
        await storage.setAlarm(job.nextAt);
      });
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const action = url.pathname.replace(/^\/+/, "");
    const body =
      request.method === "POST"
        ? await request.json().catch(() => ({}))
        : {};

    if (url.hostname === "delivery") {
      const result = await this.state.blockConcurrencyWhile(() =>
        changeDelivery(this.state.storage, action, body)
      );
      return Response.json(result);
    }

    if (action === "get") {
      return Response.json(await this.read());
    }

    if (action === "clear") {
      return Response.json(await this.clear(body.revision));
    }

    if (action === "add-media") {
      const current = await this.read();
      const next = addMediaToSession(current, body.item || {});
      // Close the gap before the separate touch request updates the revision.
      if (body.item?.message_id != null) next.revision = body.item.message_id;
      return Response.json(await this.write(next));
    }

    if (action === "set-markdown") {
      const current = await this.read();
      const next = setPendingMarkdown(
        current,
        body.markdown || "",
        body.message || {}
      );
      return Response.json(await this.write(next));
    }

    if (action === "touch") {
      const current = await this.read();
      const next = touchSession(current, body.message || {});
      return Response.json(await this.write(next));
    }

    if (action === "schedule-album") {
      return Response.json(await this.scheduleAlbum(body));
    }

    if (action === "replace") {
      const next = {
        ...emptyMediaSession(),
        ...(body.session || {}),
        items: Array.isArray(body.session?.items)
          ? body.session.items
          : [],
      };
      return Response.json(await this.write(next));
    }

    return new Response("Not found", { status: 404 });
  }
}

function draftSessionName(message) {
  const chatId = message?.chat?.id;
  const userId = message?.from?.id || chatId;
  return String(chatId) + ":" + String(userId);
}

function draftSessionStub(namespace, message) {
  if (!namespace) return null;
  const id = namespace.idFromName(draftSessionName(message));
  return namespace.get(id);
}

async function callDraftSession(stub, action, payload) {
  if (!stub) throw new Error("DRAFT_SESSIONS binding is not configured");
  const response = await stub.fetch("https://draft-session/" + action, {
    method: payload === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(
      "DraftSession " + action + " failed: HTTP " + response.status
    );
  }
  return response.json();
}

async function getDraftSession(stub) {
  return callDraftSession(stub, "get");
}

async function clearDraftSession(stub, revision) {
  return callDraftSession(stub, "clear", { revision });
}

async function addDraftMedia(stub, item) {
  return callDraftSession(stub, "add-media", { item });
}

async function setDraftMarkdown(stub, markdown, message) {
  return callDraftSession(stub, "set-markdown", { markdown, message });
}

async function touchDraftSession(stub, message) {
  return callDraftSession(stub, "touch", { message });
}

async function replaceDraftSession(stub, session) {
  return callDraftSession(stub, "replace", { session });
}

async function scheduleAlbumFinalize(stub, meta) {
  return callDraftSession(stub, "schedule-album", meta);
}

export {
  TTL_MS,
  ALBUM_QUIET_MS,
  draftSessionName,
  draftSessionStub,
  getDraftSession,
  clearDraftSession,
  addDraftMedia,
  setDraftMarkdown,
  touchDraftSession,
  replaceDraftSession,
  scheduleAlbumFinalize,
};
