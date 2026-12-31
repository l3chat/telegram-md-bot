# Working on the Telegram Markdown Worker

## Resume

1. Read [HANDOFF.md](HANDOFF.md) for the Russian handover and reusable start prompt. Check the current task, local changes, branch, remote main SHA, open PRs and last deployed version before writing. A release tag, a documentation commit and a deployed build may differ.
2. Read [CONTEXT.md](CONTEXT.md), [PROGRESS.md](PROGRESS.md) and [PLAN.md](PLAN.md). The roadmap contains proposals. Follow the user's current scope and existing authorizations. A handoff does not grant new access.
3. For incidents, read [RECOVERY.md](RECOVERY.md) first. Before publishing, follow [TESTING.md](TESTING.md) and [SECURITY.md](SECURITY.md). After an interruption check whether an operation already completed.

## Current planning boundary · 2026-12-31

Read [the Markdown editor brief](docs/MARKDOWN_EDITOR.ru.md) with [PLAN.md](PLAN.md) and [TODO.md](TODO.md). The lead rich-v2.3 UX priority is a Telegram Mini App for pasting and editing source before the Telegram composer transforms it. The owner requested documentation and prioritization only. Until the owner separately requests implementation, do not start coding, prototyping, changing bot menus, registering a Mini App or changing deployment settings. This applies to delegated work too. Keep runtime test automation on the reliability backlog and avoid expanding monitoring.

## Work safely

- Keep credentials, chat IDs, raw updates, logs with token-bearing URLs and private documents out of git, tests and reports. Use synthetic fixtures. Preserve Worker bindings, migrations, stored content, pending updates, statistics salt and dashboard settings.
- Keep owner-only commands behind the private sender and chat checks. A Telegram menu controls presentation only.
- Keep the five locales aligned for affected help, menus, notices and documentation. Verify UI behavior in the relevant runtime when possible.
- Work on a branch. Review the diff, tests and GitHub checks before merging. Main triggers Workers Builds even for documentation. Check the exact merge commit independently of the version string.
- When parallel work is in scope, assign non-overlapping files, share the same baseline and designate one integration owner. A single agent can run the same sequence.

## Leave a usable checkpoint

Record changes, test evidence, unverified assumptions and next action in [PROGRESS.md](PROGRESS.md). Update the handoff when the release or priorities change. Label local, mocked, CI, deployed and user-confirmed results separately. Never assume a previous temporary workspace is available.
