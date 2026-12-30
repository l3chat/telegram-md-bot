# Recovery

1. Check the deployed commit in Workers Builds, the production smoke job, and /health. Check /diagnostics privately for backlog, recent errors and last scheduled check. If owner access is disabled, use the Cloudflare dashboard.
2. For a regression, roll back to the last verified compatible Worker version in Cloudflare Deployments. The pre-release receipt fix is commit 09d52ca. That build lacks the new access controls. Prefer a forward fix when possible. Check cron triggers separately.
3. Preserve all Durable Object namespaces, migrations, secrets and the pending Telegram queue. Do not clear storage, drop updates or rotate secrets as a routine rollback step.
4. Reconcile main with a reviewed revert or correction. Run CI and recheck production. Do not move a released tag.
5. If delivery stopped during an external send, check the destination before resending. A successful Telegram send followed by an interrupted local checkpoint can duplicate a part. Automatic retries are bounded and depend on Telegram redelivery. After exhaustion, inspect the draft and send only missing content.
