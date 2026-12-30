import { prepareRichMarkdownMedia } from "./media.js";
import { splitRichMessage } from "./rich-split.js";
import { trackStat } from "./stats-store.js";
import { savePreparedShare } from "./share-store.js";
import { t } from "./i18n.js";
// Only use these live bindings at alarm time. Sharing the Worker send path
// keeps file limits, Telegram error handling and topic buttons consistent.
import {
  MAX_RICH_MESSAGE_PARTS,
  sendRichMessagePart,
  inlineMediaFromSent,
  attachShareButton,
} from "./index.js";

async function attachAlbumShare(env, job, part, sent) {
  if (!env.SHARES || job.user_id == null || !sent?.result?.message_id) return;
  const locale = job.locale || "en";
  const media = inlineMediaFromSent(part, sent.result);
  const token = await savePreparedShare(env.SHARES, env, job.user_id, {
    markdown: part.markdown,
    ...(media.length ? { media } : {}),
  }, {
    title: t(locale, "inlineSendTitle"),
    description: t(locale, "inlineSendDescription"),
  });
  if (token) {
    await attachShareButton(token, job.chat_id, sent.result.message_id, locale, env.BOT_TOKEN);
  }
}

export async function finalizeAlbumDraft(env, session, job, checkpoint) {
  const prepared = prepareRichMarkdownMedia(session.markdown, session, {
    appendUnreferenced: true,
  });
  const parts = splitRichMessage(prepared.markdown, prepared.media);
  if (prepared.tooMany || prepared.missing.length || !parts.length ||
      parts.length > MAX_RICH_MESSAGE_PARTS) {
    const error = new Error("Album cannot be sent");
    error.name = "BotOperationError";
    throw error;
  }

  for (let i = job.nextPart || 0; i < parts.length; i++) {
    // A user may have cleared or replaced the draft during the previous
    // share-button request. Do not send further parts from an obsolete job.
    if (i > 0 && !await checkpoint(i)) return false;
    const sent = await sendRichMessagePart(env.BOT_TOKEN, job.chat_id, parts[i]);
    const current = await checkpoint(i + 1);
    await trackStat(env.STATS, "rich_messages", job.user_id);
    if (!current) return false;
    try {
      await attachAlbumShare(env, job, parts[i], sent);
    } catch (error) {
      // The Rich Message was already accepted. Never repeat it for a button.
      console.warn("Album sharing unavailable", error?.telegram?.error_code || error?.name);
    }
  }
  return true;
}
