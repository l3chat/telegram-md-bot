# Telegram Markdown Worker

Snapshot dated 2026-12-31. Start with [HANDOFF.md](HANDOFF.md) for the operator's Russian handover. The current release at this checkpoint is [rich-v2.2.1](https://github.com/l3chat/telegram-md-bot/releases/tag/rich-v2.2.1), commit `2690dd439a7e1c91fa961e876cd0daaa03b1aa57`. Verify remote main and [production health](https://tg-md-bot.lechat-reg.workers.dev/health) when resuming.

## Runtime map

| Path | Responsibility |
|---|---|
| `src/index.js` | HTTP routes, authenticated Telegram updates, command dispatch, delivery and scheduled handler |
| `src/delivery.js`, `src/draft-session.js` | Atomic claims, leases, bounded retries, checkpoints and draft persistence |
| `src/download.js`, `src/zip.js`, `src/media.js` | Bounded reads, archive validation and attachment mapping |
| `src/rich-split.js`, `src/format.js` | Split Rich Messages and preserve entities in text fallback |
| `src/album-finalizer.js`, `src/share-store.js` | Album recovery and owner-bound prepared shares |
| `src/admin.js`, `src/owner-menu.js`, `src/bot-profile.js` | Private authorization and reports, chat-scoped menu and public profile |
| `src/stats-store.js`, `src/monitor.js` | Cumulative and rolling metrics, periodic checks and optional alerts |
| `src/i18n.js`, `src/privacy.js` | User-facing help and privacy copy in five languages |

## Boundaries and persistence

- Cloudflare Worker `tg-md-bot` builds from main. [wrangler.jsonc](wrangler.jsonc) specifies compatibility date `2026-02-03`, Node compatibility, dashboard variable retention, rate limits and a five-minute cron. The project uses Durable Objects without KV.
- `DRAFT_SESSIONS` uses separate objects for chat/user drafts and `delivery:<update_id>`. Drafts expire after 24 hours of inactivity. Delivery records retain confirmed steps for 24 hours after the last processing attempt. Attempts are limited to four. A 120-second lease can be renewed or reclaimed.
- A completed delivery is acknowledged without resending. Transient errors depend on Telegram redelivery. A crash after Telegram accepts a send but before local confirmation can still repeat a part. Preserve revision checks when clearing drafts.
- `SHARES` holds prepared shares for 24 hours. Inline retrieval checks sender identity. `TEST_FIXTURES` supports the demo. Avoid running live demo commands as automated health checks.
- `STATS` holds aggregate counters, active-user records, the monitor snapshot and private menu reconciliation state. Delivery counters are batched asynchronously. A snapshot can lag the current message. Historical totals predate some newer counters.
- Public commands and five translations are maintained separately from owner scopes. The scheduler reconciles owner commands even if incident notifications are disabled. The owner menu contains nine public menu commands and five additions including the public /ping command.

## Current direction

The file regression was fixed and verified. A separate paste problem occurs in the Telegram client before a webhook arrives. An uploaded UTF-8 document remains the reliable workaround for preserving Markdown source.

The [proposed Markdown editor](docs/MARKDOWN_EDITOR.ru.md) is the top rich-v2.3 UX priority. It would open a plain input surface before paste and allow editing, preview, text file import and explicit submission. No Mini App, new route or editor storage has been added. Hosting and transfer are undecided. See [PLAN.md](PLAN.md) and [PROGRESS.md](PROGRESS.md). Security and reliability remain essential. Monitoring expansion is deferred.
