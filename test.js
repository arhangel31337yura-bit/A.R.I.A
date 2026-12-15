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
test("OpenAI audio is appended as PCM", () => {
  assert.deepEqual(packets("openai", "audio", "AAA="), [
    { type: "input_audio_buffer.append", audio: "AAA=" },
  ]);
});
test("Gemini text and picture use separate inputs", () => {
  assert.deepEqual(packets("google", "text", "Привет"), [
    { realtimeInput: { text: "Привет" } },
  ]);
  assert.equal(
    packets("google", "video", "img")[0].realtimeInput.video.mimeType,
    "image/jpeg",
  );
});
test("OpenAI receives the selected voice and project", () => {
  const { session } = setup({
    provider: "openai",
    voice: "cedar",
    context: "Мир 2",
  });
  assert.equal(session.audio.output.voice, "cedar");
  assert.match(session.instructions, /Мир 2/);
});
test("first frame and insignificant noise", () => {
  assert(changed([0, 5, 0, 0], null));
  assert(!changed([0, 8, 0, 0], [0, 10, 0, 0]));
});
