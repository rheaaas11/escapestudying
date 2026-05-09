export const DEFAULT_REALTIME_TRANSCRIPTION_MODEL = "gpt-realtime-whisper";
export const DEFAULT_REALTIME_TRANSCRIPTION_LANGUAGE = "en";

export function buildRealtimeTranscriptionClientSecretBody({
  model = DEFAULT_REALTIME_TRANSCRIPTION_MODEL,
  language = DEFAULT_REALTIME_TRANSCRIPTION_LANGUAGE,
  prompt = "",
} = {}) {
  const transcription = {
    model,
  };

  if (language.trim()) {
    transcription.language = language.trim();
  }

  if (prompt.trim() && model !== DEFAULT_REALTIME_TRANSCRIPTION_MODEL) {
    transcription.prompt = prompt.trim();
  }

  return {
    expires_after: {
      anchor: "created_at",
      seconds: 600,
    },
    session: {
      type: "transcription",
      audio: {
        input: {
          transcription,
        },
      },
    },
  };
}

export function extractRealtimeClientSecret(data) {
  const clientSecret =
    readString(data, ["value"]) ??
    readString(data, ["client_secret", "value"]) ??
    readString(data, ["session", "client_secret", "value"]);
  const expiresAt =
    readNumber(data, ["expires_at"]) ??
    readNumber(data, ["client_secret", "expires_at"]) ??
    readNumber(data, ["session", "client_secret", "expires_at"]);

  if (!clientSecret) {
    throw new Error("OpenAI realtime response did not include a client secret.");
  }

  return {
    clientSecret,
    expiresAt,
  };
}

function readString(source, path) {
  const value = readPath(source, path);

  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function readNumber(source, path) {
  const value = readPath(source, path);

  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readPath(source, path) {
  return path.reduce((value, key) => {
    if (!value || typeof value !== "object") {
      return undefined;
    }

    return value[key];
  }, source);
}
