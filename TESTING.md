# Verification

Use Node 20 or later. Run npm ci, npm test, npm audit --omit=dev and python3 .github/check-history.py in a full checkout. Run git diff --check before publication.

Tests use synthetic updates and mocked Telegram calls. Cover duplicate arrivals, interruption, permanent errors, retry delays, multipart fallback, stale album jobs, unsupported files, ZIP budgets, owner access, topic sharing, translations and alert recovery.

After deployment verify /health shows the release version, both /health/webhook and /health/telegram return only a positive ok flag, and localized privacy and landing pages load. Check the Cloudflare build for the exact merged commit. These checks do not send messages. A real user session is required for end-to-end testing in a forum.

For file handling, also exercise the deployed compatibility date in workerd with a mocked Telegram endpoint. Return a file path for getFile and a UTF-8 CRLF Markdown response for the download. Check for one sendRichMessage, zero internal errors and no repeated send on redelivery. Node fetch accepts redirect modes that older Workers compatibility dates reject.

## Reproducible baseline

From a clean full checkout with Node 20 or later and Python 3, run the following. Record the SHA, Node version and results. The rich-v2.2.1 baseline passed 106 Node tests. The count is a checkpoint, not a threshold for future versions.

```bash
git rev-parse HEAD
node --version
npm ci
npm test
npm audit --omit=dev --audit-level=high
python3 .github/check-history.py
git diff --check
git diff --cached --check
```

[CI](.github/workflows/ci.yml) checks out full history and runs on PRs and pushes targeting main, plus Mondays at 05:15 UTC. A local scan from an archive with a reconstructed Git history has limited coverage.

## Runtime replay and acceptance

There is no checked-in workerd replay command yet. The manual exercise at this checkpoint used a temporary esbuild bundle exposing the default Worker and the four Durable Object classes, isolated SQLite-backed instances, and an intercepted outbound service. Match the compatibility date and flags in [wrangler.jsonc](wrangler.jsonc). Do not use real bindings, tokens or user uploads.

| Scenario | Expected observation |
|---|---|
| Markdown document, same update twice | One file request, one formatted result, successful duplicate acknowledgement |
| Valid ZIP | Download, unpack and send once. Check multipart data when media are present |
| Redirect, empty input or size overrun | No redirect followed, no invalid Rich Message sent, readable error |
| Repeated temporary failure | Three deferrals followed by final acknowledgement on attempt four. At most one courtesy notice for a document. No additional send during a 429 flood wait |
| Restart after one confirmed part | Resume from the unconfirmed part |
| Non-owner or group requests owner report | No private data. Menu visibility alone never grants access |

## Deployment checks

```bash
base=https://tg-md-bot.lechat-reg.workers.dev
for path in health health/webhook health/telegram; do
  curl -fsS --max-time 15 "$base/$path" || exit 1
  printf '\\n'
done
```

The [smoke workflow](.github/workflows/smoke.yml) checks the expected version, public pages and endpoints. For a documentation-only merge the version remains unchanged, so verify Workers Builds for the merge SHA as well. The release job is conditional on the commit title prefix. A skipped release is expected for ordinary documentation updates. For a versioned release review the build constant, smoke expectation, release condition, tag, notes, README translations and changelog together.

A health check cannot demonstrate that Telegram downloads or displays a document. If an authorized operator tests delivery, record the result without private content.

## Future editor acceptance matrix · no implementation yet

Use the [product brief](docs/MARKDOWN_EDITOR.ru.md) when planning validation. These scenarios are not part of the current passing suite. Record client version and platform when testing is later authorized. Start with Android phone and tablet, then cover iOS, Desktop and Web.

| Scenario | Expected observation |
|---|---|
| Open before pasting | Source is pasted into a multiline field without opening the chat rich editor. The keyboard leaves essential actions reachable |
| Source fidelity | Compare pasted and imported UTF-8 text with a synthetic original. Check CRLF, indentation, empty lines, backticks, lists, quotes, formulas, tables, links and emoji |
| Preview and return | The source and selection survive. No message is sent. Preview content cannot run scripts or fetch remote media automatically |
| Existing draft or unsaved changes | Replacing a file or closing the editor offers a way to retain work. Unrelated chat media stay untouched |
| Limit, retry or uncertain result | Understandable feedback, recoverable source and no unintended second send. Check boundaries once transfer limits are agreed |
| Submit and share | Explicit submission creates the intended result in the private chat. A second action is required for a different chat or topic |
| Compatibility and isolation | Verify the five locales, owner and public menus, separate users, ordinary chat input, document uploads, ZIP and albums |

Use [the manual Markdown sample](MANUAL_TEST_CONTENT.md) as one fixture. Distinguish an interception by the native composer before send from a server-side error after an update is delivered.
