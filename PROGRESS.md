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
