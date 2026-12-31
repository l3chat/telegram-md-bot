# Project progress

## Current checkpoint · 2026-12-31

[rich-v2.2.1](https://github.com/l3chat/telegram-md-bot/releases/tag/rich-v2.2.1) is the last verified release at this handover. The sender confirmed the previously failing Markdown submission worked after deployment. No open action remains for that reproduction. See [HANDOFF.md](HANDOFF.md) for resumption and [PLAN.md](PLAN.md) for candidate work.

## Planning update · 2026-12-31

The owner selected a [Markdown source editor in a Telegram Mini App](docs/MARKDOWN_EDITOR.ru.md) as the leading rich-v2.3 UX priority after Telegram intercepted pasted Markdown. The brief, decision points and acceptance cases are documented. Programming is explicitly deferred. The proposed runtime test harness remains a reliability candidate. No new monitoring scope, dates or budget were approved.

## Released work

| Change | Evidence |
|---|---|
| Media acknowledgement fix | [PR #1](https://github.com/l3chat/telegram-md-bot/pull/1) |
| rich-v2.1 delivery and monitoring | [PR #2](https://github.com/l3chat/telegram-md-bot/pull/2) |
| rich-v2.1.1 and rich-v2.1.2 response path and access feedback | [PR #3](https://github.com/l3chat/telegram-md-bot/pull/3), [PR #4](https://github.com/l3chat/telegram-md-bot/pull/4) |
| Dashboard variable retention | [PR #5](https://github.com/l3chat/telegram-md-bot/pull/5) |
| rich-v2.2 owner menu and separate reports | [PR #6](https://github.com/l3chat/telegram-md-bot/pull/6) |
| rich-v2.2.1 compatible downloads | [PR #7](https://github.com/l3chat/telegram-md-bot/pull/7) |

Handover checks passed on the release code with 106 Node tests, a local dependency audit and a separate ZIP replay in workerd with a mocked Telegram endpoint. The replay produced one send, no repeated send and zero internal errors. Full runtime replay is still outside CI. Historical test counts below refer to their respective releases.

## rich-v2.1 rollout

## Stage 0 · 2026-12-30
- Baseline commit `90c929c4`. Existing data and cumulative counters must survive upgrades.
- Reproduced duplicate counting on repeated deliveries after a failed receipt. The original cause cannot be attributed from aggregate data alone.
- Verify receipt failures, webhook readiness and production queue before enforcing webhook authentication. Keep incident details and identifiers out of the public repository.
- Next steps include durable delivery tracking, bounded retries, access control, resource limits, monitoring and release verification.

## Stage 1
- Namespace delivery records separately from drafts. Acknowledge finished deliveries, defer concurrent arrivals and reclaim abandoned leases. Retain confirmation markers for 24 hours.
- Regression checks cover repeated media, simultaneous requests and rejected receipts.

## Stage 2
- Resume confirmed Rich Message parts and text fallback chunks. Defer transient failures with bounded retries and respect Telegram retry delays. Do not retry 403.
- An external send and a local acknowledgement cannot be committed together. An interruption between them still permits a duplicate.
- The dependency lock update passed CI with the tracked history pattern check.

## Stages 3–6
- Confirmed webhook secret readiness before enforcement. Restricted owner commands and public diagnostics.
- Added bounded downloads, ZIP validation, load limits and revision-aware album recovery.
- Preserved cumulative statistics. Added rolling counters and a five-minute scheduled check. Private notifications require operator opt-in.

## Stage 7
- Local suite passed 93 tests. Updated help, privacy and README in five languages.
- CI, production smoke and release status are recorded in GitHub Actions. Cloudflare reports the build on the merge commit. See RECOVERY.md for fallback steps.

## rich-v2.1.1
- Batch delivery counters using the atomic claim ordinal. Use waitUntil for their storage and remove two redundant audit writes from /ping. Preserve durable delivery checks.
- Render stats and diagnostics using native Telegram entities. Add /details as an owner-only alias in private chat. A literal Markdown quote is still content.

## rich-v2.1.2 and deployment configuration
- Explain restricted /details access in private chat and point to /stats. Preserve dashboard variables with keep_vars.

## rich-v2.2
- Schedule per-chat commands for the private owner scope. Retain the public commands and verify authorization independently on each request.
- Split activity, service health and security into three localized reports. Indicate the last monitor sample and stale data.
- Run menu maintenance independently of notification opt-in. Resume interrupted language updates and retire obsolete scopes.

## rich-v2.2.1
- Reproduced an unsupported Request redirect mode in workerd. A successful getFile was followed by an exception before the first download request.
- Switched to manual redirects with explicit rejection. The same offline replay now sends once and ignores completed redelivery. No user files are stored in the repository.
