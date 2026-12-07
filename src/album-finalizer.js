import { prepareRichMarkdownMedia } from "./media.js";
import { splitRichMessage } from "./rich-split.js";
import { trackStat } from "./stats-store.js";
import { savePreparedShare } from "./share-store.js";
import { t } from "./i18n.js";

const MAX_RICH_MESSAGE_PARTS = 10;

async function telegramApiCall(method, token, payload) {
  const response = await fetch(
    "https://api.telegram.org/bot" + token + "/" + method,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  const data = await response.json();
  if (!data.ok) {
    throw new Error(method + " failed: " + JSON.stringify(data));
  }
  return data;
}

function extensionForMime(mimeType, kind) {
  const mime = String(mimeType || "").toLowerCase();
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  if (mime === "audio/mpeg") return ".mp3";
  if (mime.includes("ogg")) return ".ogg";
  if (mime === "video/mp4") return ".mp4";
  if (kind === "photo" || kind === "image_document") return ".jpg";
  return "";
}

function exportBundleFromAlbum(session) {
  return {
    markdown: String(session?.markdown || ""),
    items: (session?.items || []).map((item, index) => {
      let name = item.file_name || item.alias || ("media_" + (index + 1));
      if (!/\.[A-Za-z0-9]{1,8}$/.test(name)) {
        name += extensionForMime(item.mime_type, item.kind);
      }
      return {
        file_id: item.file_id,
        file_name: name,
        mime_type: item.mime_type || "application/octet-stream",
        kind: item.kind || "document",
      };
    }),
  };
}

async function finalizeAlbumDraft(
  token,
  chatId,
  session,
  stats = null,
  statsUserId = null,
  shares = null,
  env = null,
  locale = "en"
) {
  const prepared = prepareRichMarkdownMedia(session.markdown, session, {
    appendUnreferenced: true,
  });

  if (prepared.tooMany) {
    throw new Error("Album contains too many media items");
  }
  if (prepared.missing.length > 0) {
    throw new Error("Album Markdown references missing media");
  }

  const parts = splitRichMessage(prepared.markdown, prepared.media);
  if (parts.length > MAX_RICH_MESSAGE_PARTS) {
    throw new Error("Album would create too many Rich Messages");
  }

  for (const part of parts) {
    const sent = await telegramApiCall("sendRichMessage", token, {
      chat_id: chatId,
      rich_message:
        part.media.length > 0
          ? { markdown: part.markdown, media: part.media }
          : { markdown: part.markdown },
    });
    await trackStat(stats, "rich_messages", statsUserId);

    if (
      shares &&
      env &&
      statsUserId != null &&
      sent?.result?.message_id &&
      !(part.media || []).some(
        (item) => item?.media?.type === "photo_from_document"
      )
    ) {
      try {
        const shareToken = await savePreparedShare(
          shares,
          env,
          statsUserId,
          {
            markdown: part.markdown,
            ...(part.media.length > 0 ? { media: part.media } : {}),
          },
          {
            title: t(locale, "inlineSendTitle"),
            description: t(locale, "inlineSendDescription"),
            export_bundle: exportBundleFromAlbum(session),
          }
        );

        if (shareToken) {
          await telegramApiCall("editMessageReplyMarkup", token, {
            chat_id: chatId,
            message_id: sent.result.message_id,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: t(locale, "sendToChat"),
                    switch_inline_query_chosen_chat: {
                      query: "share_" + shareToken,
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
                    callback_data: "topic_" + shareToken,
                  },
                ],
                [
                  {
                    text: t(locale, "exportZip"),
                    callback_data: "zip_" + shareToken,
                  },
                ],
              ],
            },
          });
        }
      } catch (error) {
        console.error("Could not prepare album inline share", error);
      }
    }
  }
}

export { finalizeAlbumDraft };
