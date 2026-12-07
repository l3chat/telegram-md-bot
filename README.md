[English](README.md) · [Русский](README.ru.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Українська](README.uk.md)

# Markdown → Rich Message

**Telegram Markdown & Media Converter**

[Open @tgMdFormatter_bot in Telegram](https://t.me/tgMdFormatter_bot) · [Landing page](https://miniapps.lechat-reg.workers.dev/markdown-rich-message/) · [Markdown tutorial](docs/tutorial/test-page.en.md)

![Markdown to Telegram Rich Message demo](https://raw.githubusercontent.com/l3chat/miniApps/main/markdown-rich-message/demo.svg)

Write Markdown, send it to Telegram, and get a polished **Rich Message** with long text, tables, formulas and media.

**Try it now:** open the bot and send `/test en` for a live demonstration.

A public Telegram bot that turns Markdown into structured Telegram Rich Messages.

Built with **GPT-6.1** · Source: https://github.com/l3chat/telegram-md-bot

## Features

- Markdown → Telegram Rich Message
- Long structured messages
- Automatic splitting of documents longer than one Rich Message limit
- Headings, lists, quotes, tables, code blocks and links
- Photos, audio, voice messages, video and files inside the same Rich Message
- Automatic media linking — users do not need to write `tg://...` URLs
- Accepts Markdown as text or as `.md`, `.markdown`, or `.txt` files
- Temporary multi-message drafts backed by Cloudflare Durable Objects
- Automatic draft expiry after 24 hours
- Localized UI in:
  - English
  - Russian
  - German
  - French
  - Ukrainian

## Basic usage

### Text only

Send Markdown directly:

```md
# Title

This is **bold** and this is *italic*.

- one
- two
```

The bot returns one formatted Rich Message. If the document is too large for a single Rich Message, it is split automatically into multiple structured Rich Messages at safe Markdown boundaries.

### Text with media

The simplest workflow:

1. Send photos, audio, video, voice messages or files.
2. Send the Markdown text or a `.md/.txt` file.
3. The bot automatically builds one Rich Message.

If Markdown contains a local media reference such as:

```md
![](photo.jpg "Caption")
```

and a file named `photo.jpg` was uploaded, the bot inserts it at that location.

Uploaded media that are not explicitly referenced are appended automatically.

### Photo with caption

A single photo can be sent together with a Markdown caption. The bot uses the caption as the document text and builds one Rich Message.

## Commands

- `/help` — usage help
- `/help en`
- `/help ru`
- `/help de`
- `/help fr`
- `/help uk`
- `/media` — list media waiting in the current draft
- `/send` — build the current draft
- `/clear` — discard the current draft
- `/privacy` — show the localized privacy notice and public privacy-page link
- `/stats` — show DAU, 7-day users, MAU, updates, Rich Messages, media, errors and referral sources
- `/version` — show Worker build and public-profile version
- `/share` — get a tracked share link
- `/test` — print the localized Rich Message Test Page directly in the bot chat

The bot automatically chooses the UI language from Telegram's `language_code`; unsupported languages fall back to English.

## Public Telegram profile

The bot's public Telegram profile is synchronized manually with the hidden `/syncprofile` command. Automatic profile synchronization is intentionally disabled to avoid Telegram Bot API profile-update rate limits:

- localized command menus;
- localized display name;
- localized short description;
- localized full description.

Supported profile languages: **EN / RU / DE / FR / UK**.

The default profile is English.

## Privacy

The bot provides a localized `/privacy` command.

A public privacy page is served directly by the Worker:

```text
https://<worker>.workers.dev/privacy
```

Language can be selected with `?lang=en|ru|de|fr|uk`.

A repository copy is also available in `PRIVACY.md`.

## Architecture

```text
Telegram
   ↓ webhook
Cloudflare Worker
   ↓
DraftSession Durable Object
   ↓
Telegram Bot API / sendRichMessage
```

Each user/chat pair gets an independent `DraftSession` Durable Object.

The object stores only temporary draft metadata such as:

- Markdown draft
- Telegram `file_id` values
- file names / aliases
- media order
- album state

Actual photos and audio remain hosted by Telegram.

Durable Object state is automatically removed after 24 hours using an alarm.

## Project structure

```text
src/
├── index.js          # Telegram webhook and bot workflow
├── media.js          # Media detection and Rich Markdown media mapping
├── draft-session.js  # Durable Object draft storage
├── i18n.js           # EN/RU/DE/FR/UK localization
└── format.js         # Legacy sendMessage fallback formatter

test/
├── index.test.js
├── media.test.js
└── i18n.test.js

wrangler.jsonc        # Cloudflare Worker + Durable Object configuration
```

## Deployment

### Requirements

- Cloudflare Workers account
- Telegram bot token from BotFather
- Node.js 20+
- Wrangler

### Secrets

Configure:

- `BOT_TOKEN`
- `WEBHOOK_SECRET` (recommended)

### Durable Object

`wrangler.jsonc` already contains the binding:

```json
{
  "durable_objects": {
    "bindings": [
      {
        "name": "DRAFT_SESSIONS",
        "class_name": "DraftSession"
      }
    ]
  },
  "migrations": [
    {
      "tag": "v1",
      "new_sqlite_classes": ["DraftSession"]
    }
  ]
}
```

No KV namespace is required.

### Deploy

```bash
npm ci
npm test
npx wrangler deploy
```

### Set Telegram webhook

```text
POST https://api.telegram.org/bot<BOT_TOKEN>/setWebhook
```

Example JSON body:

```json
{
  "url": "https://<worker>.workers.dev",
  "secret_token": "<WEBHOOK_SECRET>"
}
```

## Health check

Open the Worker URL in a browser.

Current build returns:

```text
tg-md-bot: OK worker-v1
```

## Demo document

A full manual demo / regression test is available in:

- `RICH_MESSAGE_DEMO.md`

It exercises headings, lists, task lists, quotes, tables, code, links, formulas and media placement.

## Media test fixtures

The repository includes deterministic test media in [`test-media/`](test-media/README.md):

- five numbered PNG images;
- two short MP3 chimes;
- two short MP4 number-transition videos.

They are intended for manual media-linking, album, `/media`, and `/send` regression tests.

## Testing

Run:

```bash
npm test
```

CI runs automatically on pushes and pull requests to `main`.

## Security and privacy notes

- Bot token and webhook secret are stored as Cloudflare secrets.
- Incoming webhooks can be verified with `WEBHOOK_SECRET`.
- Draft state is isolated per chat/user pair.
- Draft state expires automatically after 24 hours.
- Media binaries are not copied into Durable Object storage; Telegram `file_id` references are stored instead.

## Current limits

Telegram Rich Messages have platform limits, including message size and media count. The bot uses a conservative ~30,000-character target per Rich Message and automatically splits longer Markdown at structural boundaries where possible. It avoids creating a new part at every heading; H1/H2 boundaries are preferred only when the current part is already substantially filled. A single operation is capped at **10 Rich Messages**. This is usually around 300,000 characters, but it is **not a hard character limit**: document structure can affect the number of generated parts. Fenced code blocks are reopened/closed when a single code block itself must be split. Media are attached only to the chunk that references them. The bot currently enforces a maximum of **50 media items** in one prepared document.

## Status

Active development. Recent fixes and milestones are tracked in [CHANGELOG.md](CHANGELOG.md).

Current production architecture:

**Rich Messages + Durable Objects + automatic media linking + five UI languages.**


## Localized documentation

### README

- [English](README.md)
- [Русский](README.ru.md)
- [Deutsch](README.de.md)
- [Français](README.fr.md)
- [Українська](README.uk.md)

### Privacy

- [English](PRIVACY.en.md)
- [Русский](PRIVACY.ru.md)
- [Deutsch](PRIVACY.de.md)
- [Français](PRIVACY.fr.md)
- [Українська](PRIVACY.uk.md)

### Bot description

- [English](BOT_DESCRIPTION.md)
- [Русский](BOT_DESCRIPTION.ru.md)
- [Deutsch](BOT_DESCRIPTION.de.md)
- [Français](BOT_DESCRIPTION.fr.md)
- [Українська](BOT_DESCRIPTION.uk.md)


## Public hardening

The public Worker includes three protection layers:

- per-user Cloudflare Rate Limiting bindings: up to 90 incoming updates/minute;
- an additional heavy-operation limit of 40/minute for Markdown, media, files, `/test`, and `/send`;
- rate-limit notices are themselves limited to one per minute per user.

The standard Telegram Bot API can download files via `getFile` only up to **20 MB**, so oversized text files are rejected with a localized explanation before download.

A single bot operation is limited to **10 Rich Messages**. At the normal ~30,000-character target this is often around 300,000 characters, but 300,000 is only an approximation, not a fixed document-size threshold. Structural constraints can change the number of parts.

Telegram/API failures are mapped to localized actionable messages for:

- flood/rate limits;
- invalid or expired file references;
- unsupported/invalid Rich Message formatting;
- platform size/count limits;
- unexpected errors.

## Production smoke test

`.github/workflows/smoke.yml` runs after every push to `main` and waits for the Cloudflare production Worker to expose the expected health version.

It verifies:

- production health response;
- English privacy page;
- German localized privacy page;
- GPT-6.1 attribution and GitHub link on the public privacy page.

The smoke workflow retries for several minutes so it can tolerate normal Cloudflare deployment delay.


## Automatic album finalization

Telegram albums arrive as several webhook updates. The bot now uses the per-user DraftSession Durable Object as a quiet-period coordinator.

- every album item refreshes the draft;
- if the album contains a caption/Markdown, a 2-second quiet timer is scheduled;
- each later item moves that timer forward;
- after the album becomes quiet, the bot automatically builds and sends the Rich Message;
- if an album has no caption, send Markdown next and the existing media-first workflow completes it;
- `/send` remains available as a manual fallback.

## Webhook diagnostics

The production Worker exposes two health endpoints:

- `/health/telegram` — Telegram bot/webhook status;
- `/health/webhook` — last minimal webhook-response diagnostic event.

The diagnostic record intentionally excludes message text, file contents, and personal identifiers.


## Usage statistics

The `/stats` command reports activity counted from the moment this feature was deployed:

- DAU (last 24 hours);
- active users over 7 days;
- MAU (last 30 days);
- incoming updates;
- successfully sent Rich Messages;
- media events;
- errors.

Active-user tracking is privacy-preserving and retained for at most 30 days. Message text and file contents are not included in statistics.


## Public landing page

The Worker serves a localized landing page at:

```text
https://tg-md-bot.lechat-reg.workers.dev/
```

Available languages: `?lang=en|ru|de|fr|uk`.

The main call-to-action uses a Telegram deep link with `start=website`, so website referrals can be measured without cookies or third-party analytics.

## Referral tracking

Telegram `/start` payloads are used for lightweight source attribution.

Examples:

```text
https://t.me/tgMdFormatter_bot?start=website
https://t.me/tgMdFormatter_bot?start=share
https://t.me/tgMdFormatter_bot?start=github
https://t.me/tgMdFormatter_bot?start=reddit
```

The first recorded source is retained with the privacy-preserving active-user record. `/stats` shows, per source:

- active referred users in the 30-day window;
- how many of them have successfully created at least one Rich Message.

No cookies, browser fingerprinting, message contents, or raw Telegram user IDs are used for attribution.


## Promotion assets

Ready-to-publish launch copy and channel-specific templates: [PROMOTION.md](PROMOTION.md)

- Landing page: https://miniapps.lechat-reg.workers.dev/markdown-rich-message/
- Telegram bot: https://t.me/tgMdFormatter_bot
- Live tutorial: send `/test en` (or `ru/de/fr/uk`) to the bot
- Visual demo source: https://github.com/l3chat/miniApps/tree/main/markdown-rich-message


## Send to another chat

For user-created Rich Messages, the bot adds a **📤 Send to another chat** button.

The button uses Telegram inline mode:

1. Tap **Send to another chat**.
2. Choose a destination chat.
3. Telegram opens an inline result containing the prepared Rich Message.
4. Tap the result to send it.

The destination message is not marked as **Forwarded from**. Telegram shows only the standard inline attribution `via @tgMdFormatter_bot`.

Prepared share data expires automatically after 24 hours. The share token contains no message text or Telegram user ID.

### Required BotFather setting

Inline mode must be enabled once for the bot:

1. Open **@BotFather**.
2. Send `/setinline`.
3. Choose **@tgMdFormatter_bot**.
4. Set a placeholder, for example:

```text
Send a prepared Rich Message
```

This setting cannot be enabled through the Bot API itself.


## Send to a topic and ZIP packages

Each user-created Rich Message offers:

- **📤 Send to another chat** — choose a chat directly;
- **📌 Send to a topic** — copy the prepared inline command, open the target forum topic and paste it there.

The bot also accepts a **ZIP package as input**. Put one main `.md`, `.markdown`, or `.txt` file in the archive together with the images/media referenced by that document, then send the ZIP to the bot. It unpacks the archive in memory and builds the Rich Message directly.

Recommended layout:

```text
article.zip
├── document.md
├── photo.jpg
├── diagram.png
└── media/
    └── clip.mp4
```

Markdown can reference either the stored path or, when unambiguous, the basename:

```md
![](photo.jpg)
![](media/clip.mp4)
```

Preferred main document names are `document.md`, `document.markdown`, `README.md`, and `document.txt`. If the archive contains several other text files and no preferred main document can be selected unambiguously, the bot asks for a simpler package.

ZIP processing is guarded against path traversal, encrypted archives, excessive file counts, oversized expanded data and suspicious compression ratios. Archive bytes are processed transiently and are not persisted in Durable Objects.
