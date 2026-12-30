import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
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

function deflatedTextZip(text) {
  const name = "document.md";
  const data = encodeText(text);
  const compressed = deflateRawSync(data);
  const zip = makeZip([{ name, data: compressed }]);
  const store = makeZip([{ name, data }]);
  const crc = new DataView(store.buffer).getUint32(14, true);
  const view = new DataView(zip.buffer);
  const central = view.getUint32(zip.length - 6, true);
  view.setUint16(8, 8, true);
  view.setUint32(14, crc, true);
  view.setUint32(22, data.length, true);
  view.setUint16(central + 10, 8, true);
  view.setUint32(central + 16, crc, true);
  view.setUint32(central + 24, data.length, true);
  return zip;
}

test("ZIP inflation accepts an exact byte budget and bounds the actual output", () => {
  const text = "Markdown ".repeat(20);
  const zip = deflatedTextZip(text);
  const [entry] = readZipArchive(zip, { maxUncompressedBytes: text.length });
  assert.equal(new TextDecoder().decode(entry.data), text);
  assert.throws(() => readZipArchive(zip, { maxCompressionRatio: 1 }), /ratio/);
  assert.throws(() => readZipArchive(zip, { maxEntryBytes: 10 }), /too large/);

  const view = new DataView(zip.buffer);
  const central = view.getUint32(zip.length - 6, true);
  view.setUint32(central + 24, text.length - 1, true);
  assert.throws(() => readZipArchive(zip), { code: "ERR_BUFFER_TOO_LARGE" });
});

test("ZIP checks the cumulative budget before processing file contents", () => {
  const zip = makeZip([
    { name: "a", data: encodeText("abc") },
    { name: "b", data: encodeText("xyz") },
  ]);
  assert.equal(readZipArchive(zip, { maxUncompressedBytes: 6 }).length, 2);
  zip[31] ^= 1;
  assert.throws(() => readZipArchive(zip, { maxUncompressedBytes: 5 }), /allowed size/);
  assert.throws(() => readZipArchive(zip), /CRC mismatch/);
});

test("ZIP rejects inconsistent filenames, duplicate paths and control characters", () => {
  const data = encodeText("text");
  const zip = makeZip([{ name: "a.md", data }]);
  zip[30] = 98;
  assert.throws(() => readZipArchive(zip), /Inconsistent ZIP filename/);
  const duplicates = makeZip([{ name: "./a.md", data }, { name: "a.md", data }]);
  assert.throws(() => readZipArchive(duplicates), /Duplicate ZIP path/);
  for (const name of ["C:file", "a\0b.png", "x\r\ny", "a\\..\\file"]) {
    assert.throws(() => readZipArchive(makeZip([{ name, data }])), /Unsafe ZIP path/);
  }
});
