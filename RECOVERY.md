# Recovery

1. Check the deployed commit in Workers Builds, the production smoke job, and /health. Check /diagnostics privately for backlog, recent errors and last scheduled check. If owner access is disabled, use the Cloudflare dashboard.
2. For a regression, roll back to the last verified compatible Worker version in Cloudflare Deployments. For a regression introduced after rich-v2.2.1, consider commit 2690dd4 only after checking deployment history and storage compatibility. The earlier rich-v2.2 build has a known file download failure. Avoid rolling back to that build for file problems. Check cron triggers separately.
3. Preserve all Durable Object namespaces, migrations, secrets and the pending Telegram queue. Do not clear storage, drop updates or rotate secrets as a routine rollback step.
4. Reconcile main with a reviewed revert or correction. Run CI and recheck production. Do not move a released tag.
5. If delivery stopped during an external send, check the destination before resending. A successful Telegram send followed by an interrupted local checkpoint can duplicate a part. Automatic retries are bounded and depend on Telegram redelivery. After exhaustion, inspect the draft and send only missing content.

## Triage when /ping works but documents stall

- Check /version, /diagnostics and /security in the owner's private chat. A zero queue can follow retry exhaustion. Four internal errors and three duplicates can describe one document. Counts alone do not establish attribution.
- Check whether getFile succeeded and the file GET was attempted using a synthetic replay. If the Worker rejects the redirect mode, compare downloadFile in src/index.js and the actual Workers compatibility settings with [PR #7](https://github.com/l3chat/telegram-md-bot/pull/7).
- Confirm one successful result on a fresh synthetic update and no additional send when replaying its ID. Completed updates are deduplicated. After a confirmed failure, the sender may need to submit a new message.
- Check the exact build in Workers Builds, then verify the affected path. A green alert or successful /health alone is insufficient.

## Resume after a tool or quota interruption

Read [HANDOFF.md](HANDOFF.md), inspect the working tree, remote branch, PR, Actions and release tag. Resume at the first unverified step. If a merge succeeded while disconnected, inspect the build instead of merging again. Never force-push a reconstructed checkout over the remote history.

## Distinguish paste interception from a download failure

If Telegram opens its own rich editor immediately on paste, first establish whether the user sent any message. The bot cannot observe an unsent paste. Preserve the original in the source application and use a UTF-8 Markdown or text file without a caption for the current workaround. A document that was sent and then stalled belongs to the file triage above. The [proposed Mini App](docs/MARKDOWN_EDITOR.ru.md) is not deployed.
