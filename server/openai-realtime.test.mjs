import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_REALTIME_TRANSCRIPTION_MODEL,
  buildRealtimeTranscriptionClientSecretBody,
  extractRealtimeClientSecret,
} from "./openai-realtime.mjs";

test("builds a transcription-only realtime session config", () => {
  const body = buildRealtimeTranscriptionClientSecretBody();

  assert.equal(body.session.type, "transcription");
  assert.equal(
    body.session.audio.input.transcription.model,
    DEFAULT_REALTIME_TRANSCRIPTION_MODEL,
  );
  assert.equal(body.session.audio.input.transcription.language, "en");
  assert.equal("turn_detection" in body.session.audio.input, false);
  assert.equal(body.expires_after.seconds, 600);
});

test("omits prompt for the default realtime whisper model", () => {
  const body = buildRealtimeTranscriptionClientSecretBody({
    prompt: "  Keywords: mitochondria, photosynthesis  ",
  });

  assert.equal("prompt" in body.session.audio.input.transcription, false);
});

test("adds optional transcription prompt for compatible transcription models", () => {
  const body = buildRealtimeTranscriptionClientSecretBody({
    model: "gpt-4o-transcribe",
    prompt: "  Keywords: mitochondria, photosynthesis  ",
  });

  assert.equal(
    body.session.audio.input.transcription.prompt,
    "Keywords: mitochondria, photosynthesis",
  );
});

test("extracts current client secret response shape", () => {
  const secret = extractRealtimeClientSecret({
    value: "ek_test",
    expires_at: 123,
  });

  assert.deepEqual(secret, {
    clientSecret: "ek_test",
    expiresAt: 123,
  });
});

test("extracts nested client secret response shapes", () => {
  assert.deepEqual(
    extractRealtimeClientSecret({
      session: {
        client_secret: {
          value: "ek_nested",
          expires_at: 456,
        },
      },
    }),
    {
      clientSecret: "ek_nested",
      expiresAt: 456,
    },
  );
});

test("throws when OpenAI response omits client secret", () => {
  assert.throws(
    () => extractRealtimeClientSecret({ session: {} }),
    /client secret/,
  );
});
