# Roadmap

## Completed

- [x] Preserve Telegram rich-text entities in incoming text and captions
- [x] Improve long-document splitting for heading-heavy Markdown
- [x] Clarify 10-part vs. approximate character limits

- [x] Markdown → Telegram Rich Message
- [x] Plain-text / entities fallback for failed simple Rich Messages
- [x] Accept Markdown as text
- [x] Accept `.md`, `.markdown`, and `.txt` files
- [x] Photos inside Rich Messages
- [x] Audio and voice messages inside Rich Messages
- [x] Video and generic file attachments
- [x] Automatic media linking
- [x] Automatic placement of unreferenced media
- [x] Draft workflow with `/media`, `/send`, `/clear`
- [x] Replace Cloudflare KV design with Durable Objects
- [x] 24-hour automatic draft expiry
- [x] English UI
- [x] Russian UI
- [x] German UI
- [x] French UI
- [x] Ukrainian UI
- [x] GitHub Actions tests

## Before wider public release

- [x] Register localized Telegram command menus with Bot API
- [x] Add localized bot name / short description / description
- [x] Add `/privacy`
- [x] Publish a privacy notice
- [x] Add rate limiting / abuse protection
- [x] Add clearer platform-limit error messages
- [x] Add production smoke test after deployment
- [x] Add persistent webhook/response diagnostics
- [x] Review album workflow and reduce need for manual `/send`
- [x] Add more end-to-end tests for Rich Message media

## Delivered through rich-v2.2.1

- [x] ZIP input, inline sharing and topic instructions
- [x] Authenticated webhook, delivery claims, retry checkpoints and resource limits
- [x] Private owner menu, distinct reports and opt-in notifications
- [x] Dashboard variable retention and compatible file download handling

## Next decision

See [PLAN.md](PLAN.md) for candidate work and acceptance checks. Runtime integration in CI remains open. Use [HANDOFF.md](HANDOFF.md) to resume in a new session.
