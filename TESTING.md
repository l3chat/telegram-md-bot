# Verification

Use Node 20 or later. Run npm ci, npm test, npm audit --omit=dev and python3 .github/check-history.py in a full checkout. Run git diff --check before publication.

Tests use synthetic updates and mocked Telegram calls. Cover duplicate arrivals, interruption, permanent errors, retry delays, multipart fallback, stale album jobs, unsupported files, ZIP budgets, owner access, topic sharing, translations and alert recovery.

After deployment verify /health shows the release version, both /health/webhook and /health/telegram return only a positive ok flag, and localized privacy and landing pages load. Check the Cloudflare build for the exact merged commit. These checks do not send messages. A real user session is required for end-to-end testing in a forum.

For file handling, also exercise the deployed compatibility date in workerd with a mocked Telegram endpoint. Return a file path for getFile and a UTF-8 CRLF Markdown response for the download. Check for one sendRichMessage, zero internal errors and no repeated send on redelivery. Node fetch accepts redirect modes that older Workers compatibility dates reject.
