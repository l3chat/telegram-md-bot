import { test } from "node:test";
import assert from "node:assert/strict";
import {
  markdownToEntities,
  splitTelegramWithEntities,
  applyEntitiesToMarkdown,
} from "../src/format.js";
import {
  startSource,
  shareUrl,
  isZipDocument,
  detectDraftMedia,
} from "../src/index.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";

test("Telegram bold entity is restored to Rich Markdown", () => {
  const text = "This is bold";
  const markdown = applyEntitiesToMarkdown(text, [
    { type: "bold", offset: 8, length: 4 },
  ]);
  assert.equal(markdown, "This is **bold**");
});

test("Telegram caption entities are restored the same way", () => {
  const text = "photo caption";
  const markdown = applyEntitiesToMarkdown(text, [
    { type: "italic", offset: 6, length: 7 },
  ]);
  assert.equal(markdown, "photo *caption*");
});

test("bold and italics formatting survive inside lists", () => {
  const input = "- **bold**\n- __bold__";
  const { text, entities } = markdownToEntities(input);

  assert.equal(text, "• bold\n• bold\n");
  assert.equal(entities.length, 2);
  assert.deepEqual(entities[0], { type: "bold", offset: 2, length: 4 });
  assert.deepEqual(entities[1], { type: "italic", offset: 9, length: 4 });
});

test("splitTelegramWithEntities avoids splitting inside entities", () => {
  const text = "hello world";
  const entities = [{ type: "bold", offset: 6, length: 5 }];
  const parts = splitTelegramWithEntities(text, entities, 7);

  assert.equal(parts.length, 2);
  assert.deepEqual(parts[0], { text: "hello ", entities: [] });
  assert.deepEqual(parts[1], {
    text: "world",
    entities: [{ type: "bold", offset: 0, length: 5 }],
  });
});

test("tables are converted into plain text without code entities", () => {
  const input = "| A | B |\n|---|---|\n| 1 | 2 |";
  const { text, entities } = markdownToEntities(input);

  assert.ok(text.includes("A | B"));
  assert.ok(text.includes("1 | 2"));
  assert.equal(entities.length, 0);
});

test("blockquotes are emitted as blockquote entities", () => {
  const input = "> quoted line\n> second line";
  const { text, entities } = markdownToEntities(input);

  assert.equal(text, "quoted line\nsecond line\n\n");
  assert.equal(entities.length, 1);
  assert.deepEqual(entities[0], {
    type: "blockquote",
    offset: 0,
    length: text.length,
  });
});

test("manual test content matches expected entities output", () => {
  const md = readFileSync("MANUAL_TEST_CONTENT.md", "utf8");
  const expectedPath = join("test", "fixtures", "manual_test_expected.json");
  const expected = JSON.parse(readFileSync(expectedPath, "utf8"));

  const actual = markdownToEntities(md);
  assert.deepEqual(actual, expected);
});


test("Telegram start payload extracts referral source", () => {
  assert.equal(startSource("/start website"), "website");
  assert.equal(startSource("/start@tgMdFormatter_bot reddit"), "reddit");
  assert.equal(startSource("/start"), null);
  assert.equal(startSource("/start bad value"), null);
});

test("share URL uses stable bot username and referral payload", () => {
  assert.equal(
    shareUrl("share"),
    "https://t.me/tgMdFormatter_bot?start=share"
  );
});


test("ZIP document bypasses draft media storage", () => {
  const message = {
    document: {
      file_id: "zip-file-id",
      file_name: "local_translators_dialog.zip",
      mime_type: "application/zip",
    },
  };

  assert.equal(isZipDocument(message.document), true);
  assert.equal(detectDraftMedia(message, { items: [] }), null);
});
