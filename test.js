const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { setup, packets, changed } = require("./protocol");
test("Google Live PCM", () =>
  assert.equal(
    packets("google", "audio", "AA")[0].realtimeInput.audio.mimeType,
    "audio/pcm;rate=16000",
  ));
test("OpenAI image does not trigger response", () =>
  assert.equal(packets("openai", "video", "AA").length, 1));
test("OpenAI prompt triggers response", () =>
  assert.equal(packets("openai", "text", "hello")[1].type, "response.create"));
test("ignore identical frames", () => {
  assert(!changed([0, 5, 0, 0], [0, 5, 0, 0]));
  assert(changed([0, 70, 0, 0], [0, 5, 0, 0]));
});
test("key never in prompt", () =>
  assert(
    !JSON.stringify(setup({ provider: "google", key: "SECRET" })).includes(
      "SECRET",
    ),
  ));
