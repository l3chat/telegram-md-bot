import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyMediaSession,
  detectIncomingMedia,
  addMediaToSession,
  prepareRichMarkdownMedia,
} from "../src/media.js";

test("photo upload gets a reusable alias", () => {
  const item = detectIncomingMedia(
    {
      photo: [
        { file_id: "small" },
        { file_id: "large" },
      ],
    },
    emptyMediaSession()
  );

  assert.equal(item.kind, "photo");
  assert.equal(item.file_id, "large");
  assert.equal(item.alias, null);
});

test("audio upload keeps its filename as alias", () => {
  const item = detectIncomingMedia(
    {
      audio: {
        file_id: "audio-file-id",
        file_name: "lesson.mp3",
        mime_type: "audio/mpeg",
      },
    },
    emptyMediaSession()
  );

  assert.equal(item.kind, "audio");
  assert.equal(item.alias, "lesson.mp3");
});

test("local Markdown media refs become tg:// refs plus InputRichMessageMedia", () => {
  const session = addMediaToSession(emptyMediaSession(), {
    kind: "photo",
    file_id: "telegram-photo-id",
    file_name: null,
    alias: "schema.png",
    mime_type: "image/jpeg",
  });

  const prepared = prepareRichMarkdownMedia(
    '# Report\n\n![](schema.png "Diagram")\n\nDone.',
    session
  );

  assert.deepEqual(prepared.missing, []);
  assert.equal(prepared.media.length, 1);
  assert.deepEqual(prepared.media[0], {
    id: "media_1",
    media: {
      type: "photo",
      media: "telegram-photo-id",
    },
  });
  assert.ok(
    prepared.markdown.includes(
      '![](tg://photo?id=media_1 "Diagram")'
    )
  );
});

test("remote media URLs are left untouched", () => {
  const prepared = prepareRichMarkdownMedia(
    "![](https://example.org/photo.jpg)",
    emptyMediaSession()
  );

  assert.deepEqual(prepared.media, []);
  assert.deepEqual(prepared.missing, []);
  assert.equal(
    prepared.markdown,
    "![](https://example.org/photo.jpg)"
  );
});

test("missing local media is reported", () => {
  const prepared = prepareRichMarkdownMedia(
    "![](missing.png)",
    emptyMediaSession()
  );

  assert.deepEqual(prepared.missing, ["missing.png"]);
});


test("unreferenced uploaded media are appended automatically", () => {
  let session = addMediaToSession(emptyMediaSession(), {
    kind: "photo",
    file_id: "photo-id",
    file_name: null,
    alias: "photo_1",
    mime_type: "image/jpeg",
  });
  session = addMediaToSession(session, {
    kind: "audio",
    file_id: "audio-id",
    file_name: "lesson.mp3",
    alias: "lesson.mp3",
    mime_type: "audio/mpeg",
  });

  const prepared = prepareRichMarkdownMedia(
    "# Notes\n\nHello.",
    session,
    { appendUnreferenced: true }
  );

  assert.equal(prepared.media.length, 2);
  assert.ok(prepared.markdown.includes("tg://photo?id=media_1"));
  assert.ok(prepared.markdown.includes("tg://audio?id=media_2"));
  assert.equal(prepared.usedCount, 2);
});


test("session assigns generated aliases atomically", () => {
  let session = emptyMediaSession();

  session = addMediaToSession(session, {
    kind: "photo",
    file_id: "p1",
    file_name: null,
    alias: null,
    mime_type: "image/jpeg",
  });
  session = addMediaToSession(session, {
    kind: "photo",
    file_id: "p2",
    file_name: null,
    alias: null,
    mime_type: "image/jpeg",
  });

  assert.equal(session.items[0].alias, "photo_1");
  assert.equal(session.items[1].alias, "photo_2");
});


test("image document keeps filename but embeds as photo", () => {
  const item = detectIncomingMedia(
    {
      document: {
        file_id: "document-image-id",
        file_name: "261114selfi.jpg",
        mime_type: "image/jpeg",
      },
      message_id: 42,
    },
    emptyMediaSession()
  );

  assert.equal(item.kind, "image_document");
  assert.equal(item.alias, "261114selfi.jpg");

  const session = addMediaToSession(emptyMediaSession(), item);
  const prepared = prepareRichMarkdownMedia(
    "![](261114selfi.jpg)\n\nHello.",
    session
  );

  assert.deepEqual(prepared.missing, []);
  assert.equal(prepared.media.length, 1);
  assert.equal(prepared.media[0].media.type, "photo_from_document");
  assert.equal(prepared.media[0].media.media, "document-image-id");
  assert.ok(prepared.markdown.includes("tg://photo?id=media_1"));
});


test("multipart photo marker survives Rich Message preparation", () => {
  const session = addMediaToSession(emptyMediaSession(), {
    kind: "image_document",
    file_id: "doc-photo-id",
    file_name: "photo.jpg",
    alias: "photo.jpg",
    mime_type: "image/jpeg",
  });

  const prepared = prepareRichMarkdownMedia(
    "![](photo.jpg)",
    session
  );

  assert.equal(prepared.media[0].media.type, "photo_from_document");
  assert.equal(prepared.media[0].media.source_file_name, "photo.jpg");
  assert.equal(prepared.media[0].media.source_mime_type, "image/jpeg");
  assert.ok(prepared.markdown.includes("tg://photo?id=media_1"));
});

test("image documents preserve the declared download size and safe filename", () => {
  const item = detectIncomingMedia({
    document: {
      file_id: "image-file-id",
      file_name: "images/photo.jpg",
      mime_type: "image/jpeg",
      file_size: 12345,
    },
  });
  const session = addMediaToSession(emptyMediaSession(), item);
  const prepared = prepareRichMarkdownMedia("![](images/photo.jpg)", session);
  assert.equal(prepared.media[0].media.source_file_size, 12345);
  assert.equal(prepared.media[0].media.source_file_name, "photo.jpg");
});

test("ambiguous ZIP basenames require an exact file path", () => {
  const items = ["first/page.png", "second/page.png"].map(file_name => ({
    file_name, alias: file_name, file_id: file_name, kind: "image_document",
  }));
  const prepared = prepareRichMarkdownMedia("![](page.png)\n\n![](first/page.png)", { items });
  assert.deepEqual(prepared.missing, ["page.png"]);
  assert.equal(prepared.media.length, 1);
  assert.equal(prepared.media[0].media.media, "first/page.png");
  items.unshift({ file_name: "page.png", file_id: "at-root", kind: "image_document" });
  const root = prepareRichMarkdownMedia("![](page.png)", { items });
  assert.equal(root.media[0].media.media, "at-root");
});


test("duplicate media file is not appended twice", () => {
  let session = emptyMediaSession();

  const item = {
    kind: "image_document",
    file_id: "same-file-id",
    file_unique_id: "same-unique-id",
    file_name: "261114selfi.jpg",
    alias: "261114selfi.jpg",
    mime_type: "image/jpeg",
  };

  session = addMediaToSession(session, item);
  session = addMediaToSession(session, { ...item, message_id: 999 });

  assert.equal(session.items.length, 1);

  const prepared = prepareRichMarkdownMedia(
    "![](261114selfi.jpg)\n\nHello.",
    session,
    { appendUnreferenced: true }
  );

  assert.equal(prepared.media.length, 1);
  assert.equal(
    (prepared.markdown.match(/tg:\/\/photo\?id=/g) || []).length,
    1
  );
});

test("equivalent duplicate already in old draft is not appended after reference", () => {
  const session = {
    ...emptyMediaSession(),
    items: [
      {
        kind: "image_document",
        file_id: "old-a",
        file_unique_id: "same-unique-id",
        file_name: "261114selfi.jpg",
        alias: "261114selfi.jpg",
        mime_type: "image/jpeg",
      },
      {
        kind: "image_document",
        file_id: "old-b",
        file_unique_id: "same-unique-id",
        file_name: "261114selfi.jpg",
        alias: "261114selfi.jpg",
        mime_type: "image/jpeg",
      },
    ],
  };

  const prepared = prepareRichMarkdownMedia(
    "![](261114selfi.jpg)\n\nHello.",
    session,
    { appendUnreferenced: true }
  );

  assert.equal(prepared.media.length, 1);
  assert.equal(
    (prepared.markdown.match(/tg:\/\/photo\?id=/g) || []).length,
    1
  );
});
