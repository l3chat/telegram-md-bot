# Work plan

## Current decision · 2026-12-31

[rich-v2.2.1](https://github.com/l3chat/telegram-md-bot/releases/tag/rich-v2.2.1) is the released baseline. The owner prefers better usability, security and reliability over additional monitoring features. No development scope has been approved for the proposed rich-v2.3 milestone. This document records candidates for discussion.

## Recommended first increment · runtime regression tests

The Node suite passed while file downloads failed under Workers compatibility settings. A repeatable runtime test would cover that gap.

1. Use the actual Worker entry point and compatibility settings with isolated storage, synthetic credentials and a local Telegram substitute. Never send test messages to a live chat.
2. Simulate getFile, a streamed UTF-8 CRLF document and a ZIP with referenced media. Verify the download is reached, output is correct, one update produces one expected send and redelivery adds no send.
3. Exercise a 3xx, an oversized stream, a failed download, retry exhaustion and a 429. Check the final notice behavior, absence of unintended network calls and preserved draft state where applicable.
4. Demonstrate that the previous redirect behavior fails in the harness. Run the fixed case, the existing Node suite and dependency checks. Record runtime versions and reproducible commands.
5. If CI integration is requested, run the isolated test before release and verify it on a PR. Until then use the manual protocol in [TESTING.md](TESTING.md).

## Other candidates

| Priority area | Candidate | Evidence of improvement |
|---|---|---|
| User experience | Processing feedback and actionable document errors | Slow, empty and unsupported files produce a clear outcome without duplicate notices |
| Formatting | Tables, formulas, fenced code and long documents | Synthetic reference cases preserve content across part boundaries |
| Sharing | Fewer steps for topics and media | Verify private chat, group and topic paths with an authorized Telegram session |
| Security | Review ownership, data separation and resource budgets | Isolation and size-limit regression tests with synthetic data |
| Reliability | Dependency updates, release verification and rollback rehearsal | Review CI evidence, storage compatibility and rollback procedure before rollout |

Preview, editing, automatic rollback and dependency automation remain proposals. No new incident history command or expanded monitoring is planned. Keep existing alerts functional. No effort percentages or release date are committed.

## Completed rich-v2.1 acceptance plan

0. Compare incoming updates, media, errors and queue health. Preserve existing counters.
1. Claim each update durably. Check simultaneous arrivals, expiry and recovery.
2. Bound retries and checkpoint deliveries, text fallback and albums.
3. Require the webhook secret, protect privileged commands and audit dependencies and history.
4. Limit processing, downloads, ZIP expansion and output.
5. Separate deliveries, unique messages, duplicates and error categories. Add rolling 24-hour totals.
6. Schedule health checks and optional incident and recovery notifications.
7. Test in isolation, document in five languages, merge after CI, verify production and publish the release.
