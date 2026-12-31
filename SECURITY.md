# Operator controls

Keep BOT_TOKEN and WEBHOOK_SECRET in Worker secrets. Use the same secret in the Telegram webhook configuration. Missing configuration disables POST handling. Keep STATS_SALT stable. Never post credentials or raw messages in issues.

Configure ADMIN_USER_ID as the owner's positive numeric Telegram ID in Cloudflare. Without it privileged commands are disabled. The matching private chat is required even for the owner. Set MONITOR_ALERTS=true only if private notifications are desired. An optional ADMIN_CHAT_ID must match the owner. The owner must have initiated a conversation with the bot.

Monitoring runs every five minutes. It checks queue persistence, webhook health, failures, duplicate ratios and unusual media counts. Notifications have a 30-minute cooldown and include recovery. Use /diagnostics to inspect the last check. Public endpoints omit operational details.

The webhook body and UTF-8 document each have a 1 MiB cap. ZIP input is limited to 20 MiB, 60 entries, 40 MiB expanded and 200 times compression. Multipart uploads allow 40 MiB per part. Output is capped at ten parts. Per-minute limits per user are 90 requests, 40 heavy requests and six ZIPs. Heavy operations share a limit of 300 per minute per Cloudflare location. These controls are approximate.

Weekly CI checks dependencies and scans tracked history for selected credential patterns. A clean run cannot establish the absence of all secrets. Report concerns privately to the maintainer without including credentials.

## Private command menu

The five-minute job reconciles only the configured positive ADMIN_USER_ID chat scope. It keeps the owner chat ID and synchronization progress in the global StatsStore so it can remove obsolete scopes. Authorization is checked on every message even if Telegram still displays an old menu. After an owner change, verify /diagnostics in the new private chat. A pending state means Telegram has not confirmed all languages. The next check retries unfinished work. /syncprofile also refreshes the public profile and forces a private menu refresh, subject to rate limits.
