# Operator controls

Keep BOT_TOKEN and WEBHOOK_SECRET in Worker secrets. Use the same secret in the Telegram webhook configuration. Missing configuration disables POST handling. Keep STATS_SALT stable. Never post credentials or raw messages in issues.

Configure ADMIN_USER_ID as the owner's positive numeric Telegram ID in Cloudflare. Without it privileged commands are disabled. The matching private chat is required even for the owner. Set MONITOR_ALERTS=true only if private notifications are desired. An optional ADMIN_CHAT_ID must match the owner. The owner must have initiated a conversation with the bot.

Monitoring runs every five minutes. It checks queue persistence, webhook health, failures, duplicate ratios and unusual media counts. Notifications have a 30-minute cooldown and include recovery. Use /diagnostics to inspect the last check. Public endpoints omit operational details.

The webhook body and UTF-8 document each have a 1 MiB cap. ZIP input is limited to 20 MiB, 60 entries, 40 MiB expanded and 200 times compression. Multipart uploads allow 40 MiB per part. Output is capped at ten parts. Per-minute limits per user are 90 requests, 40 heavy requests and six ZIPs. Heavy operations share a limit of 300 per minute per Cloudflare location. These controls are approximate.

Weekly CI checks dependencies and scans tracked history for selected credential patterns. A clean run cannot establish the absence of all secrets. Report concerns privately to the maintainer without including credentials.

## Private command menu

The five-minute job reconciles only the configured positive ADMIN_USER_ID chat scope. It keeps the owner chat ID and synchronization progress in the global StatsStore so it can remove obsolete scopes. Authorization is checked on every message even if Telegram still displays an old menu. After an owner change, verify /diagnostics in the new private chat. A pending state means Telegram has not confirmed all languages. The next check retries unfinished work. /syncprofile also refreshes the public profile and forces a private menu refresh, subject to rate limits.

## Configuration checklist

| Setting | Intended value |
|---|---|
| BOT_TOKEN, WEBHOOK_SECRET | Runtime secrets. Never commit or print values |
| ADMIN_USER_ID | Positive numeric Telegram owner ID, preferably stored as a secret |
| MONITOR_ALERTS | Text value `true` enables alerts. A JSON boolean does not satisfy the string comparison |
| ADMIN_CHAT_ID | Optional. If configured, must match the owner for notifications |
| STATS_SALT | Keep stable across deployments when configured |

The repository sets `keep_vars` to true to preserve dashboard-managed variables. Confirm configuration by behavior, without copying secrets into git. The private /security report indicates whether notifications are enabled. The /diagnostics report includes menu readiness and last check time. A recovery message indicates the measured thresholds have cleared. Repeat the affected workflow before closing an incident.

The runtime downloads Telegram files using manual redirect handling and rejects 3xx. Keep this explicit protection when updating Workers compatibility settings. The current CI runs an audit and a pattern scan. Neither guarantees the absence of security issues.

## Proposed editor review · planning only

The [Mini App proposal](docs/MARKDOWN_EDITOR.ru.md) creates no new live endpoint. Before any future release, review the following with the owner.

- Establish a verified Telegram identity and private destination independently of client-provided IDs. Define session expiry, replay handling and access boundaries between users and drafts.
- Keep clipboard access user-initiated. Treat pasted text, file contents and preview links as untrusted. Prevent script execution and silent external requests from the preview.
- Agree what crosses the network and when. Avoid retaining source or session data in logs. Specify retention, deletion and recovery before introducing persistence. Review privacy notices in all five languages against the actual data flow.
- Budget document size, expansion, processing and rate limits across both the editor and Worker. Ensure duplicate submissions are handled without disclosing or overwriting another draft.

These are proposed acceptance conditions. The current Worker controls above apply to rich-v2.2.1.
