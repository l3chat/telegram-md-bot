import { test } from "node:test";
import assert from "node:assert/strict";
import {
  splitRichMarkdown,
  splitRichMessage,
  richLength,
} from "../src/rich-split.js";

test("short Rich Markdown stays in one chunk", () => {
  const input = "# Title\n\nHello";
  assert.deepEqual(splitRichMarkdown(input, 30000), [input]);
});

test("long Markdown splits on paragraph boundaries", () => {
  const paragraph = "x".repeat(9000);
  const input = [paragraph, paragraph, paragraph, paragraph].join("\n\n");
  const parts = splitRichMarkdown(input, 20000);

  assert.equal(parts.length, 2);
  assert.ok(parts.every((part) => richLength(part) <= 20000));
  assert.equal(parts.join("\n\n"), input);
});

test("fenced code is preserved when it must be split", () => {
  const body = Array.from({ length: 200 }, (_, i) => "print(" + i + ")").join("\n");
  const input = "```python\n" + body + "\n```";
  const parts = splitRichMarkdown(input, 800);

  assert.ok(parts.length > 1);
  for (const part of parts) {
    assert.ok(part.startsWith("```python\n"));
    assert.ok(part.endsWith("\n```"));
    assert.ok(richLength(part) <= 800);
  }
});

test("media are attached only to the chunk that references them", () => {
  const first = "# One\n\n![](tg://photo?id=media_1 \"Photo\")\n\n" + "a".repeat(2500);
  const second = "# Two\n\n![](tg://audio?id=media_2 \"Audio\")\n\n" + "b".repeat(2500);
  const media = [
    { id: "media_1", media: { type: "photo", media: "p1" } },
    { id: "media_2", media: { type: "audio", media: "a1" } },
  ];

  const parts = splitRichMessage(first + "\n\n" + second, media, 3000);
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[0].media.map((x) => x.id), ["media_1"]);
  assert.deepEqual(parts[1].media.map((x) => x.id), ["media_2"]);
});


test("many short H2 sections do not force excessive chunks", () => {
  const sections = Array.from(
    { length: 24 },
    (_, i) => "## Section " + (i + 1) + "\n\n" + "x".repeat(1800)
  );
  const input = sections.join("\n\n");
  const parts = splitRichMarkdown(input, 30000);

  assert.ok(input.length > 40000);
  assert.ok(input.length < 60000);
  assert.ok(parts.length <= 3);
  assert.ok(parts.every((part) => richLength(part) <= 30000));
});

test("chunk boundaries preserve complete Unicode code points", () => {
  const text = "🙂".repeat(255) + "🚀" + "Привет".repeat(100);
  const parts = splitRichMarkdown(text, 256);
  assert.equal(parts[0], "🙂".repeat(255) + "🚀");
  assert.equal(parts.join(""), text);
  assert.ok(parts.every(part => Array.from(part).length <= 256));
  assert.equal(richLength(text), Array.from(text).length);
});

test("many short paragraphs and lines preserve text and chunk limits", () => {
  for (const separator of ["\n\n", "\n"]) {
    const text = Array(30_000).fill("a🙂").join(separator);
    const parts = splitRichMarkdown(text);
    assert.ok(parts.length > 1);
    assert.ok(parts.every(part => Array.from(part).length <= 30_000));
    assert.equal(parts.join(separator), text);
  }
});

test("headings start new chunks once three quarters of the limit is used", () => {
  for (const width of [191, 192]) {
    const heading = "## Section";
    const initial = "🙂".repeat(width);
    const tail = "z".repeat(100);
    const parts = splitRichMarkdown([initial, heading, tail].join("\n\n"), 256);
    assert.equal(parts[0], width === 192 ? initial : initial + "\n\n" + heading);
  }
});

test("a code fence longer than the message is never multiplied across chunks", () => {
  const opening = "~~~" + "a".repeat(320);
  const body = "x".repeat(1024);
  const parts = splitRichMarkdown(opening + "\n" + body + "\n~~~", 256);
  assert.ok(parts.every(part => richLength(part) <= 256));
  assert.equal(parts.join(""), opening + body + "~~~");
});
