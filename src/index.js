import { ownerHelp } from "./owner-menu.js";
import { readLimitedBytes } from "./download.js";
import { isAdmin, operationalReport, formatReport } from "./admin.js";
import { renewLease, withDelivery, countOnce, confirm, confirmed, recordFailure, isPermanent } from "./delivery.js";
import {
  markdownToEntities,
  splitTelegramWithEntities,
  applyEntitiesToMarkdown,
} from "./format.js";
import {
  localeFromMessage,
  localeFromHelpCommand,
  localeFromTestCommand,
  t,
  helpMarkdown,
} from "./i18n.js";
import {
  isMarkdownLikeDocument,
  detectIncomingMedia,
  prepareRichMarkdownMedia,
  mediaStoredText,
  mediaListText,
} from "./media.js";
import {
  DraftSession,
  draftSessionStub,
  getDraftSession,
  clearDraftSession,
  addDraftMedia,
  setDraftMarkdown,
  touchDraftSession,
  replaceDraftSession,
  scheduleAlbumFinalize,
} from "./draft-session.js";
import {
  splitRichMessage, richLength, DEFAULT_RICH_MESSAGE_LIMIT,
} from "./rich-split.js";
import {
  BOT_PUBLIC_CONFIG_VERSION,
  syncBotProfile,
} from "./bot-profile.js";
import {
  privacyMarkdown,
  privacyHtml,
} from "./privacy.js";
import {
  testPageMarkdown,
} from "./test-page.js";
import {
  testPageWithMedia,
} from "./test-media-page.js";
import {
  TestFixtureStore,
  getOrCreateTestFixtures,
} from "./test-fixture-store.js";
import {
  StatsStore,
  trackStat,
  getStats,
  runMonitor, refreshOwnerMenu,
} from "./stats-store.js";
import {
  BOT_USERNAME,
  landingHtml,
} from "./landing.js";
import {
  ShareStore,
  savePreparedShare,
  getPreparedShare,
} from "./share-store.js";
import {
  readZipArchive,
} from "./zip.js";

const BOT_BUILD_VERSION = "rich-v2.2.1";
const MAX_TELEGRAM_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_FILE_BYTES = 1024 * 1024;
const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;
const MAX_RICH_MESSAGE_PARTS = 10;

class BotOperationError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "BotOperationError";
    this.code = code;
    Object.assign(this, details);
  }
}

class TelegramApiError extends Error {
  constructor(method, response) {
    super(method + " failed: " + response.error_code);
    this.name = "TelegramApiError";
    this.method = method;
    this.telegram = response;
  }
}

async function tgCall(method, token, payload) {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  await renewLease();
  const r = await fetch(url, {
    signal: AbortSignal.timeout(25_000),
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({ ok: false, error_code: r.status || 502 }));
  if (!data.ok) throw new TelegramApiError(method, data);
  return data;
}

function errorMessageKey(error) {
  if (error?.code === "MEDIA_TOO_LARGE") return "platformLimitError";
  if (error?.code === "DOWNLOAD_REDIRECT") return "telegramFileError";
  if (error?.code === "TEXT_INVALID") return "textDocumentReadFailed";
  if (error?.code === "TEXT_FILE_TOO_LARGE") return "textFileTooLarge";
  if (error?.code === "DOCUMENT_TOO_LONG") return "documentTooLong";
  if (error?.code === "ZIP_INVALID") return "zipInvalid";
  if (error?.code === "ZIP_NO_TEXT") return "zipNoText";
  if (error?.code === "ZIP_AMBIGUOUS_TEXT") return "zipAmbiguousText";
  if (error?.code === "ZIP_TOO_LARGE") return "zipTooLarge";

  const code = error?.telegram?.error_code;
  const description = String(
    error?.telegram?.description || error?.message || ""
  ).toLowerCase();

  if (code === 429 || description.includes("flood")) {
    return "telegramFloodWait";
  }

  if (
    description.includes("file_id") ||
    description.includes("file reference") ||
    description.includes("wrong file") ||
    description.includes("failed to get file")
  ) {
    return "telegramFileError";
  }

  if (
    description.includes("too long") ||
    description.includes("too many") ||
    description.includes("limit")
  ) {
    return "platformLimitError";
  }

  if (error instanceof TelegramApiError && error.method === "sendRichMessage") {
    return "telegramFormatError";
  }

  return "unexpectedError";
}

async function sendLocalizedError(chatId, token, locale, error, stats = null) {
  if (!isPermanent(error) || error?.telegram?.error_code === 403) throw error;
  await recordFailure(stats, error);
  try {
    const text = t(locale, errorMessageKey(error));

    await tgCall("sendMessage", token, {
      chat_id: chatId,
      text,
    });
  } catch (sendError) {
    await recordFailure(stats, sendError);
  }
}

function rateLimitKey(message) {
  const userId = message?.from?.id || message?.chat?.id || "unknown";
  return String(userId);
}

function isHeavyUpdate(message) {
  if (
    message?.document ||
    message?.photo ||
    message?.audio ||
    message?.voice ||
    message?.video
  ) {
    return true;
  }

  const text = message?.text || "";
  if (isCommand(text, ["help", "start", "privacy", "media", "clear"])) {
    return false;
  }
  return Boolean(text || message?.caption);
}

async function consumeLimiter(binding, key) {
  if (!binding?.limit) return true;
  try {
    const result = await binding.limit({ key });
    return Boolean(result?.success);
  } catch (error) {
    console.error("Rate limiter error", error?.name);
    return true;
  }
}

async function notifyRateLimited(env, chatId, locale, key, messageKey) {
  const mayNotify = await consumeLimiter(env.RATE_NOTICE_LIMITER, key);
  if (!mayNotify) return;

  try {
    await tgCall("sendMessage", env.BOT_TOKEN, {
      chat_id: chatId,
      text: t(locale, messageKey),
    });
  } catch (error) {
    console.error("Failed to send rate-limit notice", error?.name);
  }
}

function isCommand(text, names) {
  const list = Array.isArray(names) ? names : [names];
  const escaped = list.map((name) =>
    String(name).replace(/[.*+?^$()|[\]\\]/g, "\\$&")
  );
  const pattern = new RegExp(
    "^\\/(" + escaped.join("|") + ")(?:@[A-Za-z0-9_]+)?(?:\\s|$)",
    "i"
  );
  return pattern.test(text || "");
}

function isHelpCommand(text) {
  return isCommand(text, ["start", "help"]);
}

function startSource(text) {
  const match = String(text || "").trim().match(
    /^\/start(?:@[A-Za-z0-9_]+)?(?:\s+([A-Za-z0-9_-]{1,32}))?\s*$/i
  );
  return match?.[1] ? match[1].toLowerCase() : null;
}

function shareUrl(source = "share") {
  return "https://t.me/" + BOT_USERNAME + "?start=" + source;
}

function isMarkdownDocument(document) {
  return isMarkdownLikeDocument(document);
}

function isZipDocument(document) {
  const name = String(document?.file_name || "").toLowerCase();
  const mime = String(document?.mime_type || "").toLowerCase();
  return name.endsWith(".zip") || mime === "application/zip" || mime === "application/x-zip-compressed";
}

function detectDraftMedia(message, session) {
  // ZIP is a self-contained document package, not a draft media attachment.
  // It must reach the ZIP parser below instead of being stored in DraftSession.
  if (message?.document && isZipDocument(message.document)) return null;
  return detectIncomingMedia(message, session);
}

async function downloadFile(token, id, declared, limit, code) {
  const tooLarge = () => new BotOperationError(code, "Upload exceeds size limit");
  if (declared > limit) throw tooLarge();
  const info = (await tgCall("getFile", token, { file_id: id })).result;
  if (info?.file_size > limit) throw tooLarge();
  if (!info?.file_path) throw new Error("Missing file path");
  await renewLease();
  const response = await fetch("https://api.telegram.org/file/bot" + token + "/" + info.file_path,
    { signal: AbortSignal.timeout(25_000), redirect: "manual" });
  // Reject redirects explicitly. The configured Workers compatibility date
  // predates redirect: "error", which otherwise throws before the first GET.
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel().catch(() => {});
    throw new BotOperationError("DOWNLOAD_REDIRECT", "Unexpected download redirect");
  }
  if (!response.ok) throw new TelegramApiError("download", { error_code: response.status });
  try {
    return await readLimitedBytes(response, limit);
  } catch (error) {
    if (error.code === "TEXT_FILE_TOO_LARGE") throw tooLarge();
    throw error;
  }
}

function downloadTelegramDocumentBytes(token, document) {
  return downloadFile(token, document.file_id, document.file_size, MAX_TELEGRAM_FILE_BYTES, "ZIP_TOO_LARGE");
}

async function downloadTelegramDocument(token, document) {
  const bytes = await downloadFile(token, document.file_id, document.file_size, MAX_TEXT_FILE_BYTES, "TEXT_FILE_TOO_LARGE");
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!text.trim()) throw new Error("Empty document");
    return text;
  } catch {
    throw new BotOperationError("TEXT_INVALID", "Expected UTF-8");
  }
}

async function sendRichMessagePart(token, chatId, part) {
  const special = (part.media || []).filter((item) => {
    const type = String(item?.media?.type || "");
    return type === "photo_from_document" || type.endsWith("_upload");
  });

  if (special.length === 0) {
    return tgCall("sendRichMessage", token, {
      chat_id: chatId,
      rich_message:
        part.media.length > 0
          ? { markdown: part.markdown, media: part.media }
          : { markdown: part.markdown },
    });
  }

  const form = new FormData();
  form.append("chat_id", String(chatId));

  const richMedia = [];
  let uploadIndex = 0;
  let remaining = MAX_UPLOAD_BYTES;

  for (const item of part.media) {
    const rawType = String(item?.media?.type || "");

    if (rawType === "photo_from_document") {
      const bytes = await downloadFile(token, item.media.media, item.media.source_file_size,
        Math.min(remaining, MAX_TELEGRAM_FILE_BYTES), "MEDIA_TOO_LARGE");
      if (!bytes.length) throw new BotOperationError("ZIP_INVALID", "Empty media");
      remaining -= bytes.length;
      const blob = new Blob([bytes], { type: item.media.source_mime_type || "application/octet-stream" });
      const field = "rm_upload_" + uploadIndex++;
      const fileName =
        item.media.source_file_name ||
        ("image." +
          (String(item.media.source_mime_type || "").includes("png")
            ? "png"
            : String(item.media.source_mime_type || "").includes("webp")
              ? "webp"
              : "jpg"));

      form.append(field, blob, fileName);
      richMedia.push({
        id: item.id,
        media: {
          type: "photo",
          media: "attach://" + field,
        },
      });
      continue;
    }

    if (rawType.endsWith("_upload")) {
      const type = rawType.slice(0, -"_upload".length);
      const bytes = item.media.upload_bytes;
      if (!(bytes instanceof Uint8Array)) {
        throw new Error("ZIP media upload bytes are missing");
      }

      if (!bytes.length || bytes.length > remaining) {
        throw new BotOperationError("MEDIA_TOO_LARGE", "Invalid media size");
      }
      remaining -= bytes.length;
      const field = "rm_upload_" + uploadIndex++;
      const blob = new Blob(
        [bytes],
        { type: item.media.upload_mime_type || "application/octet-stream" }
      );
      form.append(
        field,
        blob,
        item.media.upload_file_name || "media"
      );
      richMedia.push({
        id: item.id,
        media: {
          type,
          media: "attach://" + field,
        },
      });
      continue;
    }

    richMedia.push(item);
  }

  form.append(
    "rich_message",
    JSON.stringify({
      markdown: part.markdown,
      media: richMedia,
    })
  );

  await renewLease();
  const response = await fetch(
    "https://api.telegram.org/bot" + token + "/sendRichMessage",
    { method: "POST", body: form, signal: AbortSignal.timeout(40_000) }
  );
  const data = await response.json();
  if (!data.ok) throw new TelegramApiError("sendRichMessage", data);
  return data;
}

function collectSentRichMedia(value, out = []) {
  if (!value || typeof value !== "object") return out;

  if (value.type === "photo" && Array.isArray(value.photo)) {
    const size = value.photo[value.photo.length - 1];
    if (size?.file_id) out.push({ type: "photo", file_id: size.file_id });
    return out;
  }

  const direct = [
    ["video", "video"],
    ["audio", "audio"],
    ["document", "document"],
    ["voice_note", "voice_note"],
    ["animation", "animation"],
  ];

  for (const [type, field] of direct) {
    if (value.type === type && value[field]?.file_id) {
      out.push({ type, file_id: value[field].file_id });
      return out;
    }
  }

  for (const child of Object.values(value)) {
    if (Array.isArray(child)) {
      for (const item of child) collectSentRichMedia(item, out);
    } else if (child && typeof child === "object") {
      collectSentRichMedia(child, out);
    }
  }

  return out;
}

function inlineMediaFromSent(part, sentMessage) {
  const sent = collectSentRichMedia(sentMessage?.rich_message?.blocks || []);
  let cursor = 0;

  return (part.media || []).map((item) => {
    const rawType = item?.media?.type;
    const expected =
      rawType.endsWith("_upload")
        ? rawType.slice(0, -"_upload".length)
        : rawType === "photo_from_document"
          ? "photo"
          : rawType === "voice_note"
            ? "voice_note"
            : rawType;

    let found = -1;
    for (let i = cursor; i < sent.length; i += 1) {
      if (sent[i].type === expected) {
        found = i;
        break;
      }
    }

    if (found >= 0) {
      cursor = found + 1;
      return {
        id: item.id,
        media: {
          type: expected,
          media: sent[found].file_id,
        },
      };
    }

    if (
      rawType !== "photo_from_document" &&
      !rawType.endsWith("_upload") &&
      typeof item?.media?.media === "string" &&
      !item.media.media.startsWith("attach://")
    ) {
      return item;
    }

    throw new Error("Could not prepare reusable inline media");
  });
}

function mimeFromZipName(name) {
  const lower = String(name || "").toLowerCase();
  if (/\.jpe?g$/.test(lower)) return "image/jpeg";
  if (/\.png$/.test(lower)) return "image/png";
  if (/\.webp$/.test(lower)) return "image/webp";
  if (/\.mp3$/.test(lower)) return "audio/mpeg";
  if (/\.m4a$/.test(lower)) return "audio/mp4";
  if (/\.ogg$|\.oga$/.test(lower)) return "audio/ogg";
  if (/\.mp4$/.test(lower)) return "video/mp4";
  if (/\.webm$/.test(lower)) return "video/webm";
  if (/\.pdf$/.test(lower)) return "application/pdf";
  return "application/octet-stream";
}

function kindFromZipName(name) {
  const mime = mimeFromZipName(name);
  if (mime.startsWith("image/")) return "image_document";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  return "document";
}

function chooseZipTextEntry(entries) {
  const textEntries = entries.filter((entry) =>
    /\.(md|markdown|txt)$/i.test(entry.name)
  );

  if (textEntries.length === 0) {
    throw new BotOperationError("ZIP_NO_TEXT", "ZIP contains no Markdown/text file");
  }

  const preferredOrder = [
    /^document\.md$/i,
    /^document\.markdown$/i,
    /^readme\.md$/i,
    /^document\.txt$/i,
  ];

  for (const pattern of preferredOrder) {
    const matches = textEntries.filter((entry) =>
      pattern.test(entry.name.split("/").pop() || "")
    );
    if (matches.length === 1) return matches[0];
  }

  if (textEntries.length === 1) return textEntries[0];

  throw new BotOperationError(
    "ZIP_AMBIGUOUS_TEXT",
    "ZIP contains multiple possible text documents"
  );
}

function prepareZipDocument(bytes) {
  let entries;
  try {
    entries = readZipArchive(bytes, {
      maxEntries: 60,
      maxUncompressedBytes: 40 * 1024 * 1024,
      maxEntryBytes: 20 * 1024 * 1024,
      maxCompressionRatio: 200,
    });
  } catch (error) {
    throw new BotOperationError(
      "ZIP_INVALID",
      String(error?.message || error)
    );
  }

  const textEntry = chooseZipTextEntry(entries);
  if (textEntry.data.length > MAX_TEXT_FILE_BYTES) {
    throw new BotOperationError("TEXT_FILE_TOO_LARGE", "ZIP text too large");
  }
  let markdown;
  try {
    markdown = new TextDecoder("utf-8", { fatal: true }).decode(textEntry.data);
  } catch {
    throw new BotOperationError(
      "ZIP_INVALID",
      "The text document inside ZIP must be UTF-8"
    );
  }

  if (!markdown.trim()) throw new BotOperationError("ZIP_NO_TEXT", "Empty ZIP text");
  const items = entries
    .filter((entry) => entry !== textEntry && entry.data.length > 0)
    .map((entry, index) => ({
      kind: kindFromZipName(entry.name),
      file_id: "zip:" + index,
      file_name: entry.name,
      alias: entry.name,
      mime_type: mimeFromZipName(entry.name),
      upload_bytes: entry.data,
    }));

  return {
    markdown,
    session: {
      items,
      markdown,
      revision: Date.now(),
      media_group_id: null,
    },
  };
}

async function attachShareButton(token, chatId, messageId, locale, botToken) {
  await tgCall("editMessageReplyMarkup", botToken, {
    chat_id: chatId,
    message_id: messageId,
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: t(locale, "sendToChat"),
            switch_inline_query_chosen_chat: {
              query: "share_" + token,
              allow_user_chats: true,
              allow_bot_chats: false,
              allow_group_chats: true,
              allow_channel_chats: true,
            },
          },
        ],
        [
          {
            text: t(locale, "sendToTopic"),
            callback_data: "topic_" + token,
          },
        ],
      ],
    },
  });
}

async function sendMarkdown(
  chatId,
  markdown,
  token,
  media = [],
  stats = null,
  statsUserId = null,
  share = null
) {
  if (!markdown?.trim()) return;

  const characters = richLength(markdown);
  if (characters > MAX_RICH_MESSAGE_PARTS * DEFAULT_RICH_MESSAGE_LIMIT) {
    throw new BotOperationError("DOCUMENT_TOO_LONG", "Document exceeds message limit", { characters });
  }
  const parts = splitRichMessage(markdown, media);

  if (parts.length > MAX_RICH_MESSAGE_PARTS) {
    throw new BotOperationError(
      "DOCUMENT_TOO_LONG",
      "Document would produce " + parts.length + " Rich Messages",
      {
        parts: parts.length,
        characters,
      }
    );
  }

  for (const [index, part] of parts.entries()) {
    const key = "part:" + index;
    if (confirmed(key)) continue;
    if (!confirmed(key + ":plain")) {
      let sent;
      try {
        sent = await sendRichMessagePart(token, chatId, part);
      } catch (error) {
        if (part.media.length || error?.telegram?.error_code !== 400) throw error;
        await confirm(key + ":plain");
      }
      if (sent) {
        await confirm(key);
        await trackStat(stats, "rich_messages", statsUserId);

        if (
          share?.namespace &&
          share?.env &&
          statsUserId != null &&
          sent?.result?.message_id
        ) {
          try {
            const inlineMedia = inlineMediaFromSent(part, sent.result);
            const richMessage = {
              markdown: part.markdown,
              ...(inlineMedia.length > 0 ? { media: inlineMedia } : {}),
            };
            const shareToken = await savePreparedShare(
              share.namespace,
              share.env,
              statsUserId,
              richMessage,
              {
                title: t(share.locale || "en", "inlineSendTitle"),
                description: t(
                  share.locale || "en",
                  "inlineSendDescription"
                ),
              }
            );
            if (shareToken) {
              await attachShareButton(
                shareToken,
                chatId,
                sent.result.message_id,
                share.locale || "en",
                token
              );
            }
          } catch (shareError) {
            console.warn("Could not prepare inline share", shareError?.name);
          }
        }

        continue;
      }
    }

    const { text: outText, entities: outEntities } =
      markdownToEntities(part.markdown);
    if (!outText) continue;

    for (const [position, chunk] of splitTelegramWithEntities(outText, outEntities).entries()) {
      const chunkKey = key + ":text:" + position;
      if (confirmed(chunkKey)) continue;
      await tgCall("sendMessage", token, {
        chat_id: chatId,
        text: chunk.text,
        entities: chunk.entities,
        disable_web_page_preview: true,
      });
      await confirm(chunkKey);
    }
    await confirm(key);
  }
}

async function sendPreparedDraft(
  chatId,
  token,
  stub,
  session,
  markdown,
  locale,
  stats = null,
  statsUserId = null,
  share = null
) {
  const prepared = prepareRichMarkdownMedia(markdown, session, {
    appendUnreferenced: true,
  });

  if (prepared.tooMany) {
    await tgCall("sendMessage", token, {
      chat_id: chatId,
      text: t(locale, "tooManyMedia"),
    });
    return false;
  }

  if (prepared.missing.length > 0) {
    await tgCall("sendMessage", token, {
      chat_id: chatId,
      text:
        t(locale, "missingMediaHeader") +
        "\n\n" +
        prepared.missing.map((name) => "• " + name).join("\n") +
        "\n\n" +
        t(locale, "missingMediaFooter"),
    });
    return false;
  }

  await sendMarkdown(
    chatId,
    prepared.markdown,
    token,
    prepared.media,
    stats,
    statsUserId,
    share
  );
  await clearDraftSession(stub, session.revision);
  return true;
}

export default {
  scheduled(controller, env, ctx) {
    ctx.waitUntil(Promise.all([runMonitor(env), refreshOwnerMenu(env)]).then(([monitor]) => monitor));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "GET") {
      if (url.pathname === "/" || url.pathname === "/home") {
        const lang = url.searchParams.get("lang") || "en";
        return new Response(landingHtml(lang), {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }

      if (url.pathname === "/health") {
        return new Response("tg-md-bot: OK " + BOT_BUILD_VERSION);
      }

      if (url.pathname === "/privacy") {
        const lang = url.searchParams.get("lang") || "en";
        return new Response(privacyHtml(lang), {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }

      if (url.pathname === "/health/webhook") {
        const ok = Boolean(env.WEBHOOK_SECRET && env.BOT_TOKEN);
        return Response.json({ ok }, { status: ok ? 200 : 503 });
      }

      if (url.pathname === "/health/telegram") {
        if (!await consumeLimiter(env.HEALTH_RATE_LIMITER, "health")) {
          return Response.json({ ok: false }, { status: 429 });
        }
        try {
          const info = await tgCall("getWebhookInfo", env.BOT_TOKEN, {});
          const ok = Boolean(info.result?.url && env.WEBHOOK_SECRET);
          return Response.json({ ok }, { status: ok ? 200 : 503 });
        } catch {
          return Response.json({ ok: false }, { status: 503 });
        }
      }

      return new Response("Not found", { status: 404 });
    }

    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
    if (!env.WEBHOOK_SECRET || !env.BOT_TOKEN) {
      return new Response("Service unavailable", { status: 503 });
    }
    const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
    if (secret !== env.WEBHOOK_SECRET) return new Response("Forbidden", { status: 403 });

    let update;
    try {
      const bytes = await readLimitedBytes(request, 1024 * 1024);
      update = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch (error) {
      return new Response("Invalid request", { status: error.code === "TEXT_FILE_TOO_LARGE" ? 413 : 400 });
    }

    if (!Number.isSafeInteger(update?.update_id) || update.update_id < 0) {
      return new Response("Invalid update", { status: 400 });
    }
    if (!update.message && !update.callback_query && !update.inline_query) {
      return new Response("OK");
    }
    try {
      return await withDelivery(env, update, () => processUpdate(update, env, url), ctx, async () => {
        const message = update.message;
        if (!message?.document || !message.chat?.id) return;
        await tgCall("sendMessage", env.BOT_TOKEN, {
          chat_id: message.chat.id,
          text: t(localeFromMessage(message), "documentProcessingFailed"),
        });
      });
    } catch (error) {
      await recordFailure(env.STATS, error);
      await trackStat(env.STATS, "webhook_errors");
      return new Response("Service unavailable", { status: 503 });
    }
  },
};

async function processUpdate(update, env, url) {
    const actor = update.message || update.callback_query || update.inline_query;
    const limiterKey = rateLimitKey(actor);
    if (!confirmed("admitted")) {
      const general = await consumeLimiter(env.USER_RATE_LIMITER, limiterKey);
      const heavy = update.message && isHeavyUpdate(update.message);
      const zip = isZipDocument(update.message?.document);
      if (!general || (heavy && !await consumeLimiter(env.HEAVY_RATE_LIMITER, limiterKey)) ||
          (zip && !await consumeLimiter(env.ZIP_RATE_LIMITER, limiterKey)) ||
          (heavy && !await consumeLimiter(env.LOAD_RATE_LIMITER, "heavy"))) {
        await countOnce(env.STATS, "rejected");
        if (actor.chat?.id) {
          await notifyRateLimited(env, actor.chat.id, localeFromMessage(actor), limiterKey,
            general ? "heavyRateLimited" : "rateLimited");
        }
        return new Response("OK");
      }
      await confirm("admitted");
    }
    const callbackQuery = update.callback_query;
    if (callbackQuery) {
      const data = String(callbackQuery.data || "");
      const match = data.match(/^topic_([a-f0-9]{24})$/i);
      const callbackLocale = localeFromMessage({ from: callbackQuery.from });

      if (!match) {
        await tgCall("answerCallbackQuery", env.BOT_TOKEN, {
          callback_query_id: callbackQuery.id,
        });
        return new Response("OK");
      }

      const shareToken = match[1];
      const prepared = await getPreparedShare(
        env.SHARES,
        env,
        shareToken,
        callbackQuery.from?.id
      );

      if (!prepared) {
        await tgCall("answerCallbackQuery", env.BOT_TOKEN, {
          callback_query_id: callbackQuery.id,
          text: t(callbackLocale, "inlineExpired"),
          show_alert: true,
        });
        return new Response("OK");
      }

      if (!confirmed("callback")) {
        await tgCall("answerCallbackQuery", env.BOT_TOKEN, {
          callback_query_id: callbackQuery.id,
        });
        await confirm("callback");
      }

      const targetChatId = callbackQuery.message?.chat?.id;
      if (!targetChatId) return new Response("OK");

      const inlineCommand = "@" + BOT_USERNAME + " share_" + shareToken;
      await tgCall("sendMessage", env.BOT_TOKEN, {
        chat_id: targetChatId,
        text: t(callbackLocale, "topicInstruction") + "\n\n" + inlineCommand,
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: t(callbackLocale, "copyInline"),
                copy_text: { text: inlineCommand },
              },
            ],
          ],
        },
      });
      return new Response("OK");
    }

    const inlineQuery = update.inline_query;
    if (inlineQuery) {
      const match = String(inlineQuery.query || "")
        .trim()
        .match(/^share_([a-f0-9]{24})$/i);
      const inlineLocale = localeFromMessage({ from: inlineQuery.from });

      if (!match) {
        await tgCall("answerInlineQuery", env.BOT_TOKEN, {
          inline_query_id: inlineQuery.id,
          results: [],
          cache_time: 1,
          is_personal: true,
        });
        return new Response("OK");
      }

      const prepared = await getPreparedShare(
        env.SHARES,
        env,
        match[1],
        inlineQuery.from?.id
      );

      if (!prepared) {
        await tgCall("answerInlineQuery", env.BOT_TOKEN, {
          inline_query_id: inlineQuery.id,
          results: [
            {
              type: "article",
              id: "expired_" + match[1],
              title: t(inlineLocale, "inlineSendTitle"),
              description: t(inlineLocale, "inlineExpired"),
              input_message_content: {
                message_text: t(inlineLocale, "inlineExpired"),
              },
            },
          ],
          cache_time: 1,
          is_personal: true,
        });
        return new Response("OK");
      }

      await tgCall("answerInlineQuery", env.BOT_TOKEN, {
        inline_query_id: inlineQuery.id,
        results: [
          {
            type: "article",
            id: "share_" + match[1],
            title:
              prepared.title || t(inlineLocale, "inlineSendTitle"),
            description:
              prepared.description ||
              t(inlineLocale, "inlineSendDescription"),
            input_message_content: {
              rich_message: prepared.rich_message,
            },
          },
        ],
        cache_time: 1,
        is_personal: true,
      });
      return new Response("OK");
    }

    const message = update.message;
    const chatId = message?.chat?.id;
    if (!message || !chatId) return new Response("OK");

    const userId = message?.from?.id || message?.chat?.id || null;


    const admin = isAdmin(message, env);
    if (isCommand(message.text, ["syncprofile", "diagnostics", "security", "details"]) && !admin) {
      if (isCommand(message.text, "details") && message.chat.type === "private") {
        await tgCall("sendMessage", env.BOT_TOKEN, {
          chat_id: chatId, text: t(localeFromMessage(message), "privateDetails"),
        });
      }
      return new Response("OK");
    }
    const report = ["diagnostics", "security", "details"].find(name => isCommand(message.text, name));
    if (report) {
      const stats = await getStats(env.STATS);
      await tgCall("sendMessage", env.BOT_TOKEN, {
        chat_id: chatId, ...formatReport(operationalReport(stats, env, BOT_BUILD_VERSION, report, localeFromMessage(message))),
      });
      return new Response("OK");
    }

    const referralSource = startSource(message.text);
    if (isCommand(message.text, "start")) {
      await countOnce(env.STATS, "starts", userId, referralSource);
    }

    if (isCommand(message.text, "ping")) {
      await tgCall("sendMessage", env.BOT_TOKEN, { chat_id: chatId, text: "pong" });
      return new Response("OK");
    }

    if (isCommand(message.text, "syncprofile")) {
      try {
        const version = await syncBotProfile(env.BOT_TOKEN);
        const ready = await refreshOwnerMenu(env, true);
        await tgCall("sendMessage", env.BOT_TOKEN, {
          chat_id: chatId,
          text: "Profile synchronized: " + version + (ready ? "" : "\nOwner menu refresh pending."),
        });
      } catch (error) {
        console.error("Profile sync failed", error?.name);
        await tgCall("sendMessage", env.BOT_TOKEN, {
          chat_id: chatId,
          text:
            "Profile synchronization failed:\n" +
            "Check the Worker configuration.",
        }).catch(() => {});
      }
      return new Response("OK");
    }

    const locale = localeFromMessage(message);

    if (isCommand(message.text, "version")) {
      await tgCall("sendMessage", env.BOT_TOKEN, {
        chat_id: chatId,
        text: [
          t(locale, "versionTitle"),
          "",
          t(locale, "versionProfile") + ": " + BOT_PUBLIC_CONFIG_VERSION,
          t(locale, "versionBuild") + ": " + BOT_BUILD_VERSION,
          t(locale, "versionBuiltAt") + ": " +
            String(env.CF_VERSION_METADATA?.timestamp || "-")
              .replace("T", " ")
              .replace("Z", " UTC"),
          "@" + BOT_USERNAME,
        ].join("\n"),
      });
      return new Response("OK");
    }

    if (isCommand(message.text, "stats")) {
      const stats = await getStats(env.STATS);
      const since = stats.since
        ? new Date(stats.since).toISOString().slice(0, 10)
        : "-";
      await tgCall("sendMessage", env.BOT_TOKEN, {
        chat_id: chatId,
        ...formatReport([
          t(locale, "statsTitle"),
          "",
          t(locale, "statsDAU") + ": " + (stats.dau || 0),
          t(locale, "statsWAU") + ": " + (stats.wau || 0),
          t(locale, "statsMAU") + ": " + (stats.mau || 0),
          "",
          t(locale, "statsRich") + ": " + (stats.rich_messages || 0),
          ...(admin ? [
          t(locale, "statsUpdates") + ": " + (stats.updates || 0),
          t(locale, "statsMedia") + ": " + (stats.media || 0),
          t(locale, "statsErrors") + ": " + (stats.errors || 0),
          "",
          t(locale, "statsSince") + ": " + since,
          "",
          ...(Object.keys(stats.sources || {}).length ? [t(locale, "statsSources") + ":"] : []),
          ...Object.entries(stats.sources || {})
            .sort((a, b) => b[1].users - a[1].users)
            .slice(0, 25)
            .map(([source, row]) =>
              source +
              ": " +
              row.users +
              " / " +
              row.rich_users +
              " " +
              t(locale, "statsConverted")
            ),
          "", operationalReport(stats, env, BOT_BUILD_VERSION, "details", locale),
          ] : []),
        ].join("\n")),
      });
      return new Response("OK");
    }

    if (isCommand(message.text, "share")) {
      await tgCall("sendMessage", env.BOT_TOKEN, {
        chat_id: chatId,
        text:
          t(locale, "shareText") +
          "\n\n" +
          shareUrl("share") +
          "\n\n" +
          t(locale, "shareHint"),
        disable_web_page_preview: false,
      });
      return new Response("OK");
    }

    const draftStub = draftSessionStub(env.DRAFT_SESSIONS, message);
    if (isHelpCommand(message.text)) {
      const helpLocale = localeFromHelpCommand(message.text, locale);
      try {
        await sendMarkdown(
          chatId,
          helpMarkdown(helpLocale) + (admin ? "\n\n" + ownerHelp(helpLocale) : ""),
          env.BOT_TOKEN,
          [],
          env.STATS,
          null
        );
      } catch (error) {
        await sendLocalizedError(chatId, env.BOT_TOKEN, locale, error, env.STATS);
      }
      return new Response("OK");
    }

    if (isCommand(message.text, "privacy")) {
      const publicUrl =
        url.origin + "/privacy?lang=" + encodeURIComponent(locale);
      try {
        await sendMarkdown(
          chatId,
          privacyMarkdown(locale, publicUrl),
          env.BOT_TOKEN,
          [],
          env.STATS,
          null
        );
      } catch (error) {
        await sendLocalizedError(chatId, env.BOT_TOKEN, locale, error, env.STATS);
      }
      return new Response("OK");
    }

    if (isCommand(message.text, "test")) {
      try {
        const fixtures = await getOrCreateTestFixtures(
          env.TEST_FIXTURES,
          chatId
        );
        const testLocale = localeFromTestCommand(message.text, locale);
        await sendMarkdown(
          chatId,
          testPageWithMedia(testLocale),
          env.BOT_TOKEN,
          [
            { id: "test_photo", media: { type: "photo", media: fixtures.photo } },
            { id: "test_audio", media: { type: "audio", media: fixtures.audio } },
            { id: "test_video", media: { type: "video", media: fixtures.video } },
          ],
          env.STATS,
          null
        );
      } catch (error) {
        await sendLocalizedError(chatId, env.BOT_TOKEN, locale, error, env.STATS);
      }
      return new Response("OK");
    }

    if (isCommand(message.text, "media")) {
      const session = await getDraftSession(draftStub);
      await tgCall("sendMessage", env.BOT_TOKEN, {
        chat_id: chatId,
        text: mediaListText(session, locale),
      });
      return new Response("OK");
    }

    if (isCommand(message.text, "clear")) {
      if (!confirmed("cleared")) {
        await clearDraftSession(draftStub);
        await confirm("cleared");
      }
      await tgCall("sendMessage", env.BOT_TOKEN, {
        chat_id: chatId,
        text: env.DRAFT_SESSIONS
          ? t(locale, "draftCleared")
          : t(locale, "storageMissing"),
      });
      return new Response("OK");
    }

    if (isCommand(message.text, "send")) {
      const session = await getDraftSession(draftStub);
      if (!session.markdown) {
        await tgCall("sendMessage", env.BOT_TOKEN, {
          chat_id: chatId,
          text: t(locale, "noDraftText"),
        });
        return new Response("OK");
      }

      try {
        await sendPreparedDraft(
          chatId,
          env.BOT_TOKEN,
          draftStub,
          session,
          session.markdown,
          locale,
          env.STATS,
          userId,
          { namespace: env.SHARES, env, locale }
        );
      } catch (error) {
        await sendLocalizedError(chatId, env.BOT_TOKEN, locale, error, env.STATS);
      }
      return new Response("OK");
    }

    const currentSession = await getDraftSession(draftStub);
    const incomingMedia = detectDraftMedia(message, currentSession);

    if (incomingMedia) {
      await countOnce(env.STATS, "media");
      if (!env.DRAFT_SESSIONS) {
        await tgCall("sendMessage", env.BOT_TOKEN, {
          chat_id: chatId,
          text: t(locale, "mediaStorageNeeded"),
        });
        return new Response("OK");
      }

      let nextSession = await addDraftMedia(draftStub, incomingMedia);
      nextSession = await touchDraftSession(draftStub, message);

      // A caption attached to a single media message is treated as Markdown
      // for that same Rich Message. Albums are accumulated and finalized with /send.
      if (message.caption?.trim()) {
        nextSession = await setDraftMarkdown(
          draftStub,
          applyEntitiesToMarkdown(message.caption, message.caption_entities),
          message
        );
      }

      if (
        message.media_group_id &&
        nextSession.markdown &&
        env.DRAFT_SESSIONS
      ) {
        await scheduleAlbumFinalize(draftStub, {
          chat_id: chatId,
          locale,
          media_group_id: nextSession.media_group_id,
          revision: nextSession.revision,
          user_id: userId,
        });
      }

      if (message.caption?.trim() && !message.media_group_id) {
        try {
          await sendPreparedDraft(
            chatId,
            env.BOT_TOKEN,
            draftStub,
            nextSession,
            message.caption,
            locale,
            env.STATS,
            userId,
            { namespace: env.SHARES, env, locale }
          );
        } catch (error) {
          await sendLocalizedError(chatId, env.BOT_TOKEN, locale, error, env.STATS);
        }
        return new Response("OK");
      }

      // The attachment is already stored. A failed courtesy notice must
      // not force Telegram to redeliver the entire update.
      try {
        await tgCall("sendMessage", env.BOT_TOKEN, {
          chat_id: chatId,
          text: mediaStoredText(incomingMedia, locale) +
            (message.media_group_id ? "\n\n" + t(locale, "albumHint") : ""),
        });
      } catch (error) {
        await recordFailure(env.STATS, error);
      }
      return new Response("OK");
    }

    let markdown = message.text
      ? applyEntitiesToMarkdown(message.text, message.entities)
      : message.caption
        ? applyEntitiesToMarkdown(message.caption, message.caption_entities)
        : message.text;

    if (!markdown && message.document && isZipDocument(message.document)) {
      try {
        await countOnce(env.STATS, "zip");
        const zipBytes = await downloadTelegramDocumentBytes(
          env.BOT_TOKEN,
          message.document
        );
        const zipDoc = prepareZipDocument(zipBytes);
        const prepared = prepareRichMarkdownMedia(
          zipDoc.markdown,
          zipDoc.session,
          { appendUnreferenced: true }
        );

        if (prepared.tooMany) {
          throw new BotOperationError(
            "ZIP_INVALID",
            "ZIP contains too many media files"
          );
        }
        if (prepared.missing.length > 0) {
          await tgCall("sendMessage", env.BOT_TOKEN, {
            chat_id: chatId,
            text:
              t(locale, "missingMediaHeader") +
              "\n\n" +
              prepared.missing.map((name) => "• " + name).join("\n") +
              "\n\n" +
              t(locale, "missingMediaFooter"),
          });
          return new Response("OK");
        }

        await sendMarkdown(
          chatId,
          prepared.markdown,
          env.BOT_TOKEN,
          prepared.media,
          env.STATS,
          userId,
          { namespace: env.SHARES, env, locale }
        );
      } catch (error) {
        await sendLocalizedError(
          chatId,
          env.BOT_TOKEN,
          locale,
          error,
          env.STATS
        );
      }
      return new Response("OK");
    }

    if (!markdown && message.document) {
      if (!isMarkdownDocument(message.document)) {
        await tgCall("sendMessage", env.BOT_TOKEN, {
          chat_id: chatId,
          text: t(locale, "textDocumentExpected"),
        });
        return new Response("OK");
      }

      try {
        markdown = await downloadTelegramDocument(env.BOT_TOKEN, message.document);
      } catch (error) {
        if (!isPermanent(error)) throw error;
        if (error instanceof BotOperationError) {
          await sendLocalizedError(chatId, env.BOT_TOKEN, locale, error, env.STATS);
        } else {
          await recordFailure(env.STATS, error);
          await tgCall("sendMessage", env.BOT_TOKEN, {
            chat_id: chatId,
            text: t(locale, "textDocumentReadFailed"),
          });
        }
        return new Response("OK");
      }
    }

    if (!markdown) return new Response("OK");

    // If Telegram marks this as part of a media group, keep it as a draft and
    // let /send finalize after all separate updates have arrived.
    if (message.media_group_id && env.DRAFT_SESSIONS) {
      await setDraftMarkdown(draftStub, markdown, message);
      return new Response("OK");
    }

    // Media first, Markdown last: this is the zero-extra-step workflow.
    if (currentSession.items.length > 0) {
      try {
        await sendPreparedDraft(
          chatId,
          env.BOT_TOKEN,
          draftStub,
          currentSession,
          markdown,
          locale,
          env.STATS,
          userId,
          { namespace: env.SHARES, env, locale }
        );
      } catch (error) {
        await sendLocalizedError(chatId, env.BOT_TOKEN, locale, error, env.STATS);
      }
      return new Response("OK");
    }

    try {
      await sendMarkdown(
        chatId,
        markdown,
        env.BOT_TOKEN,
        [],
        env.STATS,
        userId,
        { namespace: env.SHARES, env, locale }
      );
    } catch (error) {
      await sendLocalizedError(chatId, env.BOT_TOKEN, locale, error, env.STATS);
    }
    return new Response("OK");
}

export {
  sendRichMessagePart, inlineMediaFromSent, attachShareButton,
  DraftSession,
  TestFixtureStore,
  StatsStore,
  ShareStore,
  markdownToEntities,
  splitTelegramWithEntities,
  isCommand,
  isHelpCommand,
  startSource,
  shareUrl,
  isMarkdownDocument,
  isZipDocument,
  detectDraftMedia,
  prepareZipDocument,
  sendMarkdown,
  sendPreparedDraft,
  errorMessageKey,
  isHeavyUpdate,
  MAX_RICH_MESSAGE_PARTS,
  MAX_TEXT_FILE_BYTES,
  MAX_TELEGRAM_FILE_BYTES,
};
