






.....



........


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

### If Telegram reformats pasted text

To preserve Markdown, send a UTF-8 `.md`, `.markdown` or `.txt` document without a caption. Telegram may open its own rich editor before the bot receives a message.

**Planned for rich-v2.3.** A [Markdown source editor in a Telegram Mini App](docs/MARKDOWN_EDITOR.ru.md) is the top usability priority. It would support paste, editing, text file import and preview before submission. It is not available yet.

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
- `/stats` — active users over 24 hours, 7 days and 30 days (DAU, WAU, MAU) and lifetime Rich Messages
- `/version` — show Worker build and public-profile version
- `/share` — get a tracked share link
- `/test` — print the localized Rich Message Test Page directly in the bot chat

The bot automatically chooses the UI language from Telegram's `language_code`; unsupported languages fall back to English.

## Public Telegram profile

The owner can run `/syncprofile` manually in a private chat to update the public profile. Automatic synchronization is disabled to avoid Telegram rate limits.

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

Draft state expires 24 hours after the latest activity. Each `update_id` has a separate Durable Object that tracks processing attempts and confirmed steps. The record expires 24 hours after the last processing attempt.

## Maintainer documentation

Start with [agent instructions](AGENTS.md) and the [Russian handover](HANDOFF.md). See [architecture](CONTEXT.md), [delivery history](PROGRESS.md), [planned work](PLAN.md), [verification](TESTING.md), [operator settings](SECURITY.md) and [recovery](RECOVERY.md).

## Project structure

```text
src/
├── index.js          # Telegram webhook and bot workflow
├── admin.js          # Private authorization and reports
├── owner-menu.js     # Chat-scoped command synchronization
├── download.js       # Bounded reads
├── zip.js            # Archive validation and extraction
├── media.js          # Media detection and Rich Markdown media mapping
├── draft-session.js  # Durable Object draft and delivery storage
├── delivery.js       # Duplicate detection and retry handling
├── stats-store.js    # Active users, cumulative and rolling counters
├── monitor.js        # Scheduled health checks and optional owner alerts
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

Both secrets are required.

- `BOT_TOKEN`
- `WEBHOOK_SECRET` — must match `secret_token` in `setWebhook`

Set `ADMIN_USER_ID` to the owner’s numeric Telegram ID. Alerts and recovery notices are off by default. To enable them in the owner’s private chat, set `MONITOR_ALERTS=true`. If set, `ADMIN_CHAT_ID` must match `ADMIN_USER_ID`.

### Durable Object

Use the bindings and migrations from `wrangler.jsonc`. The Worker uses `DRAFT_SESSIONS` for drafts and separate delivery records, `SHARES` for prepared messages, `TEST_FIXTURES` for test data and `STATS` for statistics and monitoring.

No KV namespace is required.

### Deploy

Workers Builds deploys main for this project. Check the build for the exact merged commit and follow [TESTING.md](TESTING.md). The following manual alternative is for a configured target. Avoid deploying twice. Dashboard variables are retained by `keep_vars`.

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

Open `/health` on the Worker URL to check the build.

```text
tg-md-bot: OK rich-v2.2.1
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
- Incoming webhooks require a matching `WEBHOOK_SECRET`.
- Draft state is isolated per chat/user pair.
- Draft state expires automatically after 24 hours.
- Media binaries are not copied into Durable Object storage; Telegram `file_id` references are stored instead.

## Current limits

Send a ZIP of up to 20 MiB. The UTF-8 text file can be up to 1 MiB, including inside the archive. Media can total up to 40 MiB per part.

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

The Worker applies per-user rate limits.

- per-user Cloudflare Rate Limiting bindings: up to 90 incoming updates/minute;
- an additional heavy-operation limit of 40/minute for Markdown, media, files, `/test`, and `/send`;
- rate-limit notices are themselves limited to one per minute per user.

The bot recognizes repeat deliveries from Telegram and skips confirmed steps when retrying after a temporary failure. A retryable failure requests redelivery from Telegram. Processing stops after four attempts. A network failure between a successful Telegram call and storing its confirmation can still lead to a duplicate.

A single bot operation is limited to **10 Rich Messages**. At the normal ~30,000-character target this is often around 300,000 characters, but 300,000 is only an approximation, not a fixed document-size threshold. Structural constraints can change the number of parts.

Telegram/API failures are mapped to localized actionable messages for:

- flood/rate limits;
- invalid or expired file references;
- unsupported/invalid Rich Message formatting;
- platform size/count limits;
- unexpected errors.

## Production smoke test

`.github/workflows/smoke.yml` runs after every push to `main` and waits for the Cloudflare production Worker to expose the expected health version.

It verifies the following endpoints and pages.

- production health response, webhook readiness, Telegram API connectivity and the landing page;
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

Public `/health/webhook` and `/health/telegram` return only an `ok` status. Use `/diagnostics` and `/security` in the owner’s private chat for details.

The scheduled monitor checks the Telegram queue, recent webhook failures, repeated deliveries, media volume and internal errors every five minutes. It sends at most one incident alert every 30 minutes and a recovery notice when the incident clears, if enabled.

## Usage statistics

The public `/stats` command returns active users over 24 hours, 7 days and 30 days (DAU, WAU, MAU) and lifetime Rich Messages.

Full statistics, `/diagnostics`, `/details`, `/security` and `/syncprofile` are available only to the bot owner (`ADMIN_USER_ID`) in a private chat.

The owner’s private menu is refreshed automatically every five minutes when needed. It includes the public commands, `/ping` and `/syncprofile`. Use `/details` for activity over 24 hours and all time, `/diagnostics` for queue and service health, and `/security` for protections and alerts. The public profile is updated manually.

The owner’s private `/stats` report also covers rolling 24-hour and cumulative counts, including deliveries, unique updates, duplicates, media, ZIP files and errors. The 24-hour window starts collecting data at upgrade time.

Active-user statistics use a salted SHA-256 hash of the user ID, last activity, first start time, first referral source and whether a Rich Message was created. Records inactive for more than 30 days are removed on the next user activity. Aggregate counters persist without message content.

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

The first recorded source stays with the active-user record. The owner’s private `/stats` report includes the following counts per source.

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
- **📌 Send to a topic** — copy the prepared inline command, open the target forum topic and paste it there. Choose the inline result to send it.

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
