# rich-v2.1 acceptance plan

0. Compare incoming updates, media, errors and queue health. Preserve existing counters.
1. Claim each update durably. Check simultaneous arrivals, expiry and recovery.
2. Bound retries and checkpoint deliveries, text fallback and albums.
3. Require the webhook secret, protect privileged commands and audit dependencies and history.
4. Limit processing, downloads, ZIP expansion and output.
5. Separate deliveries, unique messages, duplicates and error categories. Add rolling 24-hour totals.
6. Schedule health checks and optional incident and recovery notifications.
7. Test in isolation, document in five languages, merge after CI, verify production and publish the release.
