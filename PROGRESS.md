# rich-v2.1 rollout

## Stage 0 · 2026-12-30
- Baseline commit `90c929c4`. Existing data and cumulative counters must survive upgrades.
- Reproduced duplicate counting on repeated deliveries after a failed receipt. The original cause cannot be attributed from aggregate data alone.
- Verify receipt failures, webhook readiness and production queue before enforcing webhook authentication. Keep incident details and identifiers out of the public repository.
- Next steps include durable delivery tracking, bounded retries, access control, resource limits, monitoring and release verification.
