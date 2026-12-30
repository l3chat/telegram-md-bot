import { test } from "node:test";
import assert from "node:assert/strict";
import { readLimitedBytes } from "../src/download.js";

test("downloads accept a missing Content-Length and exactly the byte budget", async () => {
  const response = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array([1, 2]));
      controller.enqueue(new Uint8Array([3, 4, 5]));
      controller.close();
    },
  }));
  assert.deepEqual(await readLimitedBytes(response, 5), new Uint8Array([1, 2, 3, 4, 5]));
  assert.equal(response.body.locked, false);
  assert.equal((await readLimitedBytes(new Response(null), 0)).length, 0);
});

test("downloads cancel both oversized declarations and oversized streamed bodies", async () => {
  for (const length of ["10", "1", null]) {
    let cancelled = false;
    const body = new ReadableStream({
      pull(controller) {
        controller.enqueue(new Uint8Array([1, 2]));
      },
      cancel() {
        cancelled = true;
      },
    });
    const headers = length ? { "content-length": length } : {};
    const response = new Response(body, { headers });
    await assert.rejects(readLimitedBytes(response, 3), { code: "TEXT_FILE_TOO_LARGE" });
    assert.ok(cancelled);
    assert.equal(response.body.locked, false);
  }
});
