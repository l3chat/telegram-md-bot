function sizeError() {
  const error = new Error("Downloaded file exceeds the allowed size");
  error.code = "TEXT_FILE_TOO_LARGE";
  return error;
}

// Content-Length may be missing, compressed, or incorrect. Check every chunk
// before retaining it and cancel the upstream request on an overrun.
export async function readLimitedBytes(response, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw sizeError();
  const declared = Number(response.headers.get("content-length"));
  if (declared > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw sizeError();
  }
  if (!response.body) return new Uint8Array();

  const reader = response.body.getReader();
  let bytes = new Uint8Array();
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return bytes.subarray(0, size);
      if (value.byteLength > maxBytes - size) {
        await reader.cancel().catch(() => {});
        throw sizeError();
      }

      const needed = size + value.byteLength;
      if (needed > bytes.length) {
        const capacity = Math.max(needed, bytes.length * 2, declared || 0);
        const expanded = new Uint8Array(Math.min(capacity, maxBytes));
        expanded.set(bytes);
        bytes = expanded;
      }
      bytes.set(value, size);
      size = needed;
    }
  } finally {
    reader.releaseLock();
  }
}
