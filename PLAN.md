# Work plan

## Decision · 2026-12-31

[rich-v2.2.1](https://github.com/l3chat/telegram-md-bot/releases/tag/rich-v2.2.1) remains the released baseline. **The highest user-facing priority for the proposed rich-v2.3 milestone is a Markdown source editor in a Telegram Mini App.** The owner approved this planning direction and explicitly deferred programming. There is no approved implementation, delivery date or allocation of effort.

## Priorities for rich-v2.3

| Order | Work | Decision |
|---|---|---|
| 1 | Paste and edit Markdown before the Telegram composer transforms it | Lead UX proposal. See the [Russian product brief](docs/MARKDOWN_EDITOR.ru.md) |
| 2 | Protect document content, identity, previews and submissions | Acceptance requirements for the editor and continuing safeguards for the current bot |
| 3 | Repeatable Worker tests and reliable document delivery | Retain the runtime regression proposal below. It no longer defines the first feature |
| Later | Other usability and maintenance candidates | Reassess after the editor scope is agreed |
| Deferred | Additional monitoring features | Retain the existing checks and alerts. No incident history command is planned |

## First planning decision · Markdown source editor

Telegram may open its rich editor when text is pasted, before the bot sees an update. The proposed entry point opens a plain multiline editor in the private bot chat **before paste**. Users would paste or import a text file, edit visible markup, preview without sending, then explicitly submit to the bot. Delivery to another chat or topic remains a separate choice.

The next planning discussion should settle the launch surface, large-document transfer, preview fidelity, draft lifetime, media behavior and hosting. The existing Worker is a candidate. Preserve both command menus, existing file input and the five languages. Verify mobile keyboard behavior on Android phones and tablets first. Never promise recovery of Markdown markers already lost by the clipboard source.

See [security considerations](SECURITY.md) and [proposed acceptance checks](TESTING.md). Previewing source before submission is distinct from editing a published Telegram message. The latter remains outside the initial proposal.

## Reliability candidate · runtime regression tests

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

Automatic rollback and dependency automation remain proposals. Keep existing alerts functional.

## Completed rich-v2.1 acceptance plan

0. Compare incoming updates, media, errors and queue health. Preserve existing counters.
1. Claim each update durably. Check simultaneous arrivals, expiry and recovery.
2. Bound retries and checkpoint deliveries, text fallback and albums.
3. Require the webhook secret, protect privileged commands and audit dependencies and history.
4. Limit processing, downloads, ZIP expansion and output.
5. Separate deliveries, unique messages, duplicates and error categories. Add rolling 24-hour totals.
6. Schedule health checks and optional incident and recovery notifications.
7. Test in isolation, document in five languages, merge after CI, verify production and publish the release.
