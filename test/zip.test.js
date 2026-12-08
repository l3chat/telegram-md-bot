import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeText, makeZip, uniqueName, readZipArchive } from "../src/zip.js";
import { prepareZipDocument } from "../src/index.js";
import { prepareRichMarkdownMedia } from "../src/media.js";

test("makeZip creates a valid ZIP envelope with UTF-8 filenames", () => {
  const zip = makeZip([
    { name: "document.md", data: encodeText("# Hello") },
    { name: "картинка.jpg", data: new Uint8Array([1, 2, 3, 4]) },
  ]);

  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  assert.equal(zip[2], 0x03);
  assert.equal(zip[3], 0x04);

  const text = new TextDecoder().decode(zip);
  assert.ok(text.includes("document.md"));
  assert.ok(text.includes("картинка.jpg"));

  const end = zip.slice(-22);
  assert.equal(end[0], 0x50);
  assert.equal(end[1], 0x4b);
  assert.equal(end[2], 0x05);
  assert.equal(end[3], 0x06);
});

test("uniqueName avoids collisions while preserving extension", () => {
  const used = new Set();
  assert.equal(uniqueName("photo.jpg", used), "photo.jpg");
  assert.equal(uniqueName("photo.jpg", used), "photo_2.jpg");
  assert.equal(uniqueName("photo.jpg", used), "photo_3.jpg");
});


test("readZipArchive extracts stored ZIP entries", () => {
  const zip = makeZip([
    { name: "document.md", data: encodeText("# Hello\n\n![](photo.jpg)") },
    { name: "images/photo.jpg", data: new Uint8Array([10, 20, 30, 40]) },
  ]);

  const entries = readZipArchive(zip);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].name, "document.md");
  assert.equal(
    new TextDecoder().decode(entries[0].data),
    "# Hello\n\n![](photo.jpg)"
  );
  assert.equal(entries[1].name, "images/photo.jpg");
  assert.deepEqual([...entries[1].data], [10, 20, 30, 40]);
});

test("readZipArchive rejects path traversal", () => {
  const zip = makeZip([
    { name: "../evil.txt", data: encodeText("bad") },
  ]);
  assert.throws(() => readZipArchive(zip), /Unsafe ZIP path/);
});


test("ZIP package prepares referenced image as multipart photo upload", () => {
  const zip = makeZip([
    {
      name: "document.md",
      data: encodeText("# Hello\n\n![](photo.jpg)\n\nText after image."),
    },
    {
      name: "photo.jpg",
      data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    },
  ]);

  const pkg = prepareZipDocument(zip);
  const prepared = prepareRichMarkdownMedia(pkg.markdown, pkg.session, {
    appendUnreferenced: true,
  });

  assert.deepEqual(prepared.missing, []);
  assert.equal(prepared.media.length, 1);
  assert.equal(prepared.media[0].media.type, "photo_upload");
  assert.equal(prepared.media[0].media.upload_file_name, "photo.jpg");
  assert.ok(prepared.markdown.includes("tg://photo?id=media_1"));
});

test("ZIP package prefers document.md when another text file exists", () => {
  const zip = makeZip([
    { name: "notes.txt", data: encodeText("auxiliary") },
    { name: "document.md", data: encodeText("# Main") },
  ]);
  const pkg = prepareZipDocument(zip);
  assert.equal(pkg.markdown, "# Main");
});


test("ZIP directory entries are ignored", () => {
  const zip = makeZip([
    { name: "dialog.md", data: encodeText("# Test\n\n![](images/photo.png)") },
    { name: "images/", data: new Uint8Array([]) },
    { name: "images/photo.png", data: new Uint8Array([1, 2, 3]) },
  ]);

  const entries = readZipArchive(zip);
  assert.deepEqual(
    entries.map((entry) => entry.name),
    ["dialog.md", "images/photo.png"]
  );
  assert.ok(entries.every((entry) => entry.data.length > 0));
});
