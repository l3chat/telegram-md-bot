const DEFAULT_RICH_MESSAGE_LIMIT = 30000;
const TELEGRAM_RICH_MESSAGE_LIMIT = 32768;

function richLength(value) {
  // Count Unicode code points without allocating a full character array.
  const text = String(value || "");
  let count = 0;
  for (let i = 0; i < text.length; count++) {
    i += text.codePointAt(i) > 0xffff ? 2 : 1;
  }
  return count;
}

function splitLongLine(line, limit) {
  const parts = [];
  let start = 0;
  let count = 0;
  for (let end = 0; end < line.length;) {
    end += line.codePointAt(end) > 0xffff ? 2 : 1;
    if (++count >= limit) {
      parts.push(line.slice(start, end));
      start = end;
      count = 0;
    }
  }
  if (start < line.length) parts.push(line.slice(start));
  return parts;
}

function splitByLines(text, limit) {
  const lines = String(text || "").split(/(?<=\n)/);
  const parts = [];
  let current = "";
  let currentLength = 0;

  const flush = () => {
    if (current) parts.push(current);
    current = "";
    currentLength = 0;
  };

  for (const line of lines) {
    const length = richLength(line);
    if (length > limit) {
      flush();
      parts.push(...splitLongLine(line, limit));
      continue;
    }

    if (currentLength + length > limit) flush();
    current += line;
    currentLength += length;
  }

  flush();
  return parts;
}

function fencedCodeInfo(block) {
  const match = String(block || "").match(/^([ \t]*)(`{3,}|~{3,})([^\n]*)\n?/);
  if (!match) return null;

  const indent = match[1] || "";
  const fence = match[2];
  const opening = match[0].replace(/\n?$/, "\n");
  const lines = String(block).split("\n");

  let closingIndex = -1;
  const closingRe = new RegExp(
    "^" +
      indent.replace(/[.*+?^$()|[\]\\]/g, "\\$&") +
      fence[0].replace(/[.*+?^$()|[\]\\]/g, "\\$&") +
      "{" +
      fence.length +
      ",}\\s*$"
  );

  for (let i = lines.length - 1; i > 0; i -= 1) {
    if (closingRe.test(lines[i])) {
      closingIndex = i;
      break;
    }
  }

  if (closingIndex < 0) return null;

  return {
    opening,
    closing: indent + fence,
    body: lines.slice(1, closingIndex).join("\n"),
  };
}

function splitFencedCode(block, limit) {
  const info = fencedCodeInfo(block);
  if (!info) return null;

  const wrapperCost = richLength(info.opening) + richLength("\n" + info.closing);
  // Avoid multiplying an oversized header across every chunk. Such a fence
  // cannot wrap even a minimum-sized code fragment, so retain the raw text.
  if (wrapperCost + 64 > limit) return null;
  const bodyLimit = Math.max(64, limit - wrapperCost - 16);
  const bodyParts = splitByLines(info.body, bodyLimit);

  return bodyParts.map(
    (body) => info.opening + body.replace(/\n$/, "") + "\n" + info.closing
  );
}

function extractAtomicBlocks(markdown) {
  const lines = String(markdown || "").split("\n");
  const blocks = [];
  let current = [];
  let closingFence = null;
  let math = false;
  let detailsDepth = 0;

  const flush = () => {
    if (current.length === 0) return;
    blocks.push(current.join("\n"));
    current = [];
  };

  for (const line of lines) {
    if (!closingFence && !math && detailsDepth === 0 && line.trim() === "") {
      flush();
      continue;
    }

    current.push(line);

    if (closingFence) {
      if (closingFence.test(line)) closingFence = null;
      continue;
    }

    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      closingFence = new RegExp(
        "^\\s*" + fence[0] + "{" + fence.length + ",}\\s*$"
      );
      continue;
    }

    if (/^\s*\$\$\s*$/.test(line)) {
      math = !math;
      continue;
    }

    if (!math) {
      const opens = (line.match(/<details(?:\s[^>]*)?>/gi) || []).length;
      const closes = (line.match(/<\/details>/gi) || []).length;
      detailsDepth = Math.max(0, detailsDepth + opens - closes);
    }
  }

  flush();
  return blocks;
}

function splitOversizedBlock(block, limit) {
  const fenced = splitFencedCode(block, limit);
  if (fenced) return fenced;

  return splitByLines(block, limit);
}

function splitRichMarkdown(markdown, limit = DEFAULT_RICH_MESSAGE_LIMIT) {
  if (!markdown?.trim()) return [];

  const safeLimit = Math.min(
    Math.max(256, Number(limit) || DEFAULT_RICH_MESSAGE_LIMIT),
    TELEGRAM_RICH_MESSAGE_LIMIT
  );

  if (richLength(markdown) <= safeLimit) return [markdown];

  const blocks = extractAtomicBlocks(markdown);
  const chunks = [];
  let current = "";
  let currentLength = 0;

  const flush = () => {
    const trimmed = current.trim();
    if (trimmed) chunks.push(trimmed);
    current = "";
    currentLength = 0;
  };

  const append = (block) => {
    // Prefer to keep a top-level heading with the following section, but do
    // not force every H1/H2 to start a new Rich Message. Otherwise documents
    // with many short sections can exceed the part-count limit even when the
    // total text is small. Start a fresh chunk only when the current one is
    // already substantially filled.
    if (
      current &&
      /^#{1,2}\s+/.test(block) &&
      currentLength >= Math.floor(safeLimit * 0.75)
    ) {
      flush();
    }

    // Measure each block once. Recounting the whole candidate for every
    // short paragraph makes even small files expensive to process.
    const length = richLength(block);
    if (current && currentLength + 2 + length > safeLimit) flush();
    if (length <= safeLimit) {
      currentLength += (current ? 2 : 0) + length;
      current += (current ? "\n\n" : "") + block;
      return;
    }

    const pieces = splitOversizedBlock(block, safeLimit);
    for (const piece of pieces) {
      if (richLength(piece) <= safeLimit) {
        chunks.push(piece.trim());
      } else {
        chunks.push(...splitByLines(piece, safeLimit).map((x) => x.trim()));
      }
    }
  };

  for (const block of blocks) append(block);
  flush();

  return chunks.filter(Boolean);
}

function mediaIdsInMarkdown(markdown) {
  const ids = new Set();
  const re = /tg:\/\/(?:photo|audio|video|document)\?[^)\s"'<>]*\bid=([^&)\s"'<>]+)/gi;
  let match;
  while ((match = re.exec(String(markdown || "")))) {
    ids.add(match[1]);
  }
  return ids;
}

function mediaForChunk(markdown, media = []) {
  if (!Array.isArray(media) || media.length === 0) return [];
  const ids = mediaIdsInMarkdown(markdown);
  return media.filter((item) => ids.has(String(item?.id || "")));
}

function splitRichMessage(markdown, media = [], limit = DEFAULT_RICH_MESSAGE_LIMIT) {
  return splitRichMarkdown(markdown, limit).map((chunk) => ({
    markdown: chunk,
    media: mediaForChunk(chunk, media),
  }));
}

export {
  DEFAULT_RICH_MESSAGE_LIMIT,
  TELEGRAM_RICH_MESSAGE_LIMIT,
  richLength,
  extractAtomicBlocks,
  splitRichMarkdown,
  mediaIdsInMarkdown,
  mediaForChunk,
  splitRichMessage,
};
