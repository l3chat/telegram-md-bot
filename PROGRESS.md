# rich-v2.1 rollout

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

## rich-v2.2
- Schedule per-chat commands for the private owner scope. Retain the public commands and verify authorization independently on each request.
- Split activity, service health and security into three localized reports. Indicate the last monitor sample and stale data.
- Run menu maintenance independently of notification opt-in. Resume interrupted language updates and retire obsolete scopes.

## rich-v2.2.1
- Reproduced an unsupported Request redirect mode in workerd. A successful getFile was followed by an exception before the first download request.
- Switched to manual redirects with explicit rejection. The same offline replay now sends once and ignores completed redelivery. No user files are stored in the repository.
