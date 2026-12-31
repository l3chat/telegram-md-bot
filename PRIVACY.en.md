# Privacy Notice — Telegram Markdown Formatter

**Bot:** @tgMdFormatter_bot

Built with **GPT-6.1** · GitHub: https://github.com/l3chat/telegram-md-bot

The bot processes only content that users send for formatting into Telegram Rich Messages.

## What may be stored temporarily

- Markdown text;
- Telegram `file_id` values;
- file names or temporary aliases;
- media ordering;
- album/draft state.

Temporary draft state is isolated by chat and user.

## Retention

Draft state is deleted:

- after successful Rich Message assembly; or
- automatically no later than 24 hours after the latest draft activity.

Media binaries are **not copied into Durable Object storage**. Telegram-hosted file references are used instead.

The bot unpacks ZIP files in memory. It keeps no archive bytes in Durable Objects. For inline sharing it stores the prepared message, including text and file references, and a hash of the sender’s ID for 24 hours.

To recognize repeat deliveries, a separate Durable Object for each `update_id` stores attempt counts, status and confirmed steps for 24 hours after the last processing attempt.

## Usage statistics and monitoring

Active-user statistics use a salted SHA-256 hash of the user ID, last activity, first start time, first referral source and whether a Rich Message was created. Records older than 30 days are removed on the next user activity. Aggregate counters persist without message content.

Public `/stats` shows active user counts and the total number of Rich Messages. Only the owner can view detailed statistics in a private chat or opt in to receive operational alerts there. The bot stores the owner’s private chat ID to maintain the owner menu and remove it when access changes.

## Use of data

Submitted content is not used for advertising, profiling, or model training.

User data is not sold.

Telegram and Cloudflare may process technical request, delivery, and infrastructure metadata according to their own services and policies.

## Public privacy page

https://tg-md-bot.lechat-reg.workers.dev/privacy?lang=en
