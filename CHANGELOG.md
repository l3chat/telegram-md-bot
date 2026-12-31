# Changelog

## Planning only · 2026-12-31

- Prioritize a [Telegram Mini App for Markdown source editing](docs/MARKDOWN_EDITOR.ru.md) in the proposed rich-v2.3 roadmap. The current release remains rich-v2.2.1. No editor functionality has shipped.

## rich-v2.2.1 · 2026-12-31

- Restore file downloads on the configured Workers runtime. Reject HTTP redirects without following them.
- Report empty text and exhausted document attempts. Avoid new sends during Telegram flood waits.

## rich-v2.2 · 2026-12-31

- Add a localized private owner menu and distinct activity, health and security reports.
- Keep public commands unchanged. Retire the previous menu when owner access changes.

## rich-v2.1.2

- Explain restricted /details access in private chats. A subsequent configuration update retained dashboard variables during deployment.

## rich-v2.1.1

- Batch delivery counters, reduce blocking writes on /ping and format private diagnostics. The original /details alias became a separate report in rich-v2.2.

## rich-v2.1 · 2026-12-30

- Deduplicate authenticated updates, resume multipart messages and albums, and bound retries.
- Limit downloaded files and ZIP expansion. Update Markdown dependencies.
- Restrict operator commands, add rolling statistics and scheduled monitoring.
- Refresh help and privacy information in five languages.

## 2026-11-08

### Added
- Added **Send to a topic** flow using a copyable inline command for Telegram forum topics.
- Added **ZIP input packages**: one Markdown/text document plus referenced images/media can be sent as a single archive and converted directly into a Rich Message.
- Added an inline “Send to another chat” flow for prepared Rich Messages. It avoids the large “Forwarded from” header and uses Telegram’s standard `via @tgMdFormatter_bot` attribution instead.
- Added temporary 24-hour prepared-message storage in a dedicated Durable Object.

### Fixed
- Preserved Telegram rich-text entities when users type formatted text directly in Telegram. Bold, italic, strikethrough, inline code and related formatting are converted back into Markdown before Rich Message generation.
- Preserved formatting entities in media captions.
- Fixed excessive splitting of long Markdown documents with many H1/H2 headings. Headings no longer force a new Rich Message unless the current part is already substantially filled.
- Corrected the misleading “~300,000 characters” error explanation. The real guard is a maximum of 10 generated Rich Messages per operation; the corresponding character count depends on document structure.
- Updated CI expectations for `/version`, localized help headings and the production health build identifier.

### Documentation
- Refreshed all localized READMEs (EN/RU/DE/FR/UK).
- Documented manual-only `/syncprofile` behavior.
- Documented the current long-document splitting rules and the difference between a part-count limit and a character-count approximation.

## Earlier milestones
- Markdown → Telegram Rich Message conversion.
- Automatic media linking for photos, audio, video, voice messages and files.
- Durable Object draft storage with 24-hour expiry.
- Automatic album finalization.
- Localized UI and documentation in EN/RU/DE/FR/UK.
- `/test`, `/stats`, `/version`, `/share`, `/privacy`, `/media`, `/send` and `/clear`.
- Public landing page, webhook diagnostics and production smoke tests.
