import http from "node:http";
import { existsSync, readFileSync } from "node:fs";
import {
  DEFAULT_REALTIME_TRANSCRIPTION_LANGUAGE,
  DEFAULT_REALTIME_TRANSCRIPTION_MODEL,
  buildRealtimeTranscriptionClientSecretBody,
  extractRealtimeClientSecret,
} from "./openai-realtime.mjs";

loadDotEnv();

const PORT = Number(process.env.ELEVENLABS_PROXY_PORT ?? 8787);
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const VOICE_ID = process.env.ELEVENLABS_VOICE_ID ?? "JBFqnCBsd6RMkjVDRZzb";
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID ?? "eleven_flash_v2_5";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_ANSWER_MODEL = process.env.OPENAI_ANSWER_MODEL ?? "gpt-5.2";
const OPENAI_ROOM_GENERATION_MODEL =
  process.env.OPENAI_ROOM_GENERATION_MODEL ?? OPENAI_ANSWER_MODEL;
const OPENAI_REALTIME_TRANSCRIPTION_MODEL =
  process.env.OPENAI_REALTIME_TRANSCRIPTION_MODEL ??
  DEFAULT_REALTIME_TRANSCRIPTION_MODEL;
const OPENAI_REALTIME_TRANSCRIPTION_LANGUAGE =
  process.env.OPENAI_REALTIME_TRANSCRIPTION_LANGUAGE ??
  DEFAULT_REALTIME_TRANSCRIPTION_LANGUAGE;
const OPENAI_REALTIME_TRANSCRIPTION_PROMPT =
  process.env.OPENAI_REALTIME_TRANSCRIPTION_PROMPT ?? "";

const server = http.createServer(async (request, response) => {
  setCorsHeaders(response);

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  if (request.method === "POST" && request.url === "/api/answer-check") {
    await handleAnswerCheck(request, response);
    return;
  }

  if (
    request.method === "POST" &&
    request.url === "/api/realtime-transcription-session"
  ) {
    await handleRealtimeTranscriptionSession(response);
    return;
  }

  if (request.method === "POST" && request.url === "/api/generate-rooms") {
    await handleGenerateRooms(request, response);
    return;
  }

  if (request.method !== "POST" || request.url !== "/api/elevenlabs/tts") {
    response.writeHead(404, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "Not found" }));
    return;
  }

  if (!isConfiguredSecret(ELEVENLABS_API_KEY)) {
    response.writeHead(501, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        error: "Missing ELEVENLABS_API_KEY. Browser voice fallback will be used.",
      }),
    );
    return;
  }

  try {
    const body = await readJsonBody(request);
    const text = typeof body.text === "string" ? body.text.trim() : "";

    if (!text) {
      response.writeHead(400, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Missing text" }));
      return;
    }

    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": ELEVENLABS_API_KEY,
        },
        body: JSON.stringify({
          text,
          model_id: MODEL_ID,
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
      },
    );

    if (!upstream.ok) {
      const errorText = await upstream.text();

      response.writeHead(upstream.status, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: errorText }));
      return;
    }

    const audio = Buffer.from(await upstream.arrayBuffer());

    response.writeHead(200, {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(audio.byteLength),
      "Cache-Control": "no-store",
    });
    response.end(audio);
  } catch (error) {
    response.writeHead(500, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown server error",
      }),
    );
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`ElevenLabs proxy listening on http://127.0.0.1:${PORT}`);
});

function setCorsHeaders(response) {
  response.setHeader("Access-Control-Allow-Origin", "http://127.0.0.1:5173");
  response.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

async function handleAnswerCheck(request, response) {
  try {
    const body = await readJsonBody(request);
    const question = typeof body.question === "string" ? body.question.trim() : "";
    const submittedAnswer =
      typeof body.submittedAnswer === "string" ? body.submittedAnswer.trim() : "";
    const acceptedAnswers = Array.isArray(body.acceptedAnswers)
      ? body.acceptedAnswers
          .filter((answer) => typeof answer === "string")
          .map((answer) => answer.trim())
          .filter(Boolean)
      : [];
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";

    if (!question || !submittedAnswer || acceptedAnswers.length === 0) {
      writeJson(response, 400, {
        error: "Missing question, submittedAnswer, or acceptedAnswers",
      });
      return;
    }

    if (isExactAcceptedAnswer(submittedAnswer, acceptedAnswers)) {
      writeJson(response, 200, {
        correct: true,
        confidence: 1,
        reason: "Matched an accepted answer exactly.",
        source: "exact",
      });
      return;
    }

    if (!isConfiguredSecret(OPENAI_API_KEY)) {
      writeJson(response, 501, {
        correct: false,
        confidence: 0,
        reason: "Missing OPENAI_API_KEY. Falling back to exact matching.",
        source: "fallback",
      });
      return;
    }

    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: OPENAI_ANSWER_MODEL,
        max_output_tokens: 300,
        instructions:
          "You grade short student answers for an educational quiz. Mark correct only when the submitted answer is semantically equivalent to an accepted answer or clearly satisfies the question. Be tolerant of spelling, grammar, singular/plural, word order, symbols, and equivalent scientific wording. Do not accept vague, overly broad, partial, merely related, or contradictory answers. For numeric, formula, or unit answers, require the same value or relationship, allowing equivalent notation.",
        input: [
          {
            role: "user",
            content: JSON.stringify({
              question,
              acceptedAnswers,
              submittedAnswer,
              subject,
              topic,
            }),
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "answer_check",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              properties: {
                correct: {
                  type: "boolean",
                  description: "Whether the submitted answer should be accepted as correct.",
                },
                confidence: {
                  type: "number",
                  description: "A confidence score from 0 to 1.",
                },
                reason: {
                  type: "string",
                  description: "Brief internal reason for the decision.",
                },
              },
              required: ["correct", "confidence", "reason"],
            },
          },
        },
      }),
    });

    if (!upstream.ok) {
      const errorText = await upstream.text();

      writeJson(response, upstream.status, {
        correct: false,
        confidence: 0,
        reason: errorText,
        source: "fallback",
      });
      return;
    }

    const data = await upstream.json();
    const parsed = parseStructuredAnswerCheck(data);

    writeJson(response, 200, {
      correct: parsed.correct,
      confidence: parsed.confidence,
      reason: parsed.reason,
      source: "ai",
    });
  } catch (error) {
    writeJson(response, 500, {
      correct: false,
      confidence: 0,
      reason: error instanceof Error ? error.message : "Unknown server error",
      source: "fallback",
    });
  }
}

async function handleRealtimeTranscriptionSession(response) {
  if (!isConfiguredSecret(OPENAI_API_KEY)) {
    writeJson(response, 501, {
      error:
        "Missing OPENAI_API_KEY. Realtime speech-to-text needs the local API server to be configured with an OpenAI API key.",
    });
    return;
  }

  try {
    const upstream = await fetch(
      "https://api.openai.com/v1/realtime/client_secrets",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          buildRealtimeTranscriptionClientSecretBody({
            model: OPENAI_REALTIME_TRANSCRIPTION_MODEL,
            language: OPENAI_REALTIME_TRANSCRIPTION_LANGUAGE,
            prompt: OPENAI_REALTIME_TRANSCRIPTION_PROMPT,
          }),
        ),
      },
    );
    const responseText = await upstream.text();

    if (!upstream.ok) {
      writeJson(response, upstream.status, {
        error:
          parseErrorMessage(responseText) ??
          "OpenAI realtime transcription session creation failed.",
      });
      return;
    }

    const data = JSON.parse(responseText);
    const { clientSecret, expiresAt } = extractRealtimeClientSecret(data);

    response.setHeader("Cache-Control", "no-store");
    writeJson(response, 200, {
      clientSecret,
      expiresAt,
      model: OPENAI_REALTIME_TRANSCRIPTION_MODEL,
    });
  } catch (error) {
    writeJson(response, 500, {
      error:
        error instanceof Error
          ? error.message
          : "Unable to create OpenAI realtime transcription session.",
    });
  }
}

async function handleGenerateRooms(request, response) {
  try {
    const body = await readJsonBody(request);
    const payload = body.payload && typeof body.payload === "object"
      ? body.payload
      : body;
    const notes = Array.isArray(payload.selectedNotes)
      ? payload.selectedNotes
      : [];
    const subject = typeof body.subject === "string" && body.subject.trim()
      ? body.subject.trim()
      : "Physics";

    if (notes.length === 0) {
      writeJson(response, 400, {
        error: "Missing selectedNotes. Upload notes before generating a room.",
      });
      return;
    }

    if (!isConfiguredSecret(OPENAI_API_KEY)) {
      writeJson(response, 501, {
        error: "Missing OPENAI_API_KEY. The browser will use local fallback generation.",
      });
      return;
    }

    const noteContext = notes
      .slice(0, 4)
      .map((note, index) => ({
        id: typeof note.id === "string" ? note.id : `note-${index + 1}`,
        subject,
        chapter: typeof note.chapter === "string" ? note.chapter : "Uploaded notes",
        topic: typeof note.topic === "string" ? note.topic : `Uploaded topic ${index + 1}`,
        difficulty: typeof note.difficulty === "string" ? note.difficulty : "Mixed",
        content: String(note.content ?? "").slice(0, 4_500),
      }));

    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: OPENAI_ROOM_GENERATION_MODEL,
        max_output_tokens: 4_000,
        instructions: [
          "Generate only valid JSON for a playable educational escape room.",
          "The room must be based on the uploaded notes, not generic textbook content.",
          "Default the output subject to Physics for now, even if the extracted note metadata is mixed.",
          "Create one room with six linear levels. Each level has one clear short-answer question.",
          "Every question must include acceptedAnswers, hint, explanation, sourceExcerpt, learningObjective, relatedElementId, implementationNotes, and xpReward.",
          "Questions must be student-facing concept, definition, formula, relationship, comparison, or application questions.",
          "Do not ask about source excerpts, pages, note formatting, authors, or metadata.",
        ].join(" "),
        input: [
          {
            role: "user",
            content: JSON.stringify({
              subject,
              notes: noteContext,
              requiredShape: {
                rooms: [
                  {
                    roomId: "uploaded-physics-room",
                    subject,
                    chapter: "Uploaded notes",
                    topic: "Uploaded Physics Notes",
                    theme: "Anti-Gravity Physics Station",
                    storyIntro: "A physics station has locked its training modules. Solve the note-based questions to stabilize the room.",
                    levels: "six levels, each with one question",
                  },
                ],
              },
            }),
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "uploaded_physics_room",
            strict: true,
            schema: buildUploadedRoomSchema(),
          },
        },
      }),
    });
    const responseText = await upstream.text();

    if (!upstream.ok) {
      writeJson(response, upstream.status, {
        error:
          parseErrorMessage(responseText) ??
          "OpenAI room generation failed.",
      });
      return;
    }

    const parsed = JSON.parse(extractOutputText(JSON.parse(responseText)));
    const rooms = Array.isArray(parsed.rooms) ? parsed.rooms : [];

    if (rooms.length === 0) {
      writeJson(response, 502, {
        error: "OpenAI did not return a playable room.",
      });
      return;
    }

    writeJson(response, 200, {
      rooms: rooms.map((room, index) => ({
        ...room,
        id: room.id ?? room.roomId ?? `uploaded-physics-room-${index + 1}`,
        roomId: room.roomId ?? `uploaded-physics-room-${index + 1}`,
        subject,
        theme: "Anti-Gravity Physics Station",
        roomStyle: "antigravity-space-lab",
        aestheticPrompt:
          "Calm anti-gravity Physics station with orbital windows, experiment panels, and note-based clue objects.",
      })),
      source: "openai",
    });
  } catch (error) {
    writeJson(response, 500, {
      error: error instanceof Error ? error.message : "Room generation failed.",
    });
  }
}

function buildUploadedRoomSchema() {
  const question = {
    type: "object",
    additionalProperties: false,
    properties: {
      id: { type: "string" },
      prompt: { type: "string" },
      acceptedAnswers: {
        type: "array",
        items: { type: "string" },
        minItems: 1,
      },
      hint: { type: "string" },
      explanation: { type: "string" },
      sourceExcerpt: { type: "string" },
      learningObjective: { type: "string" },
      difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
      relatedElementId: { type: "string" },
      implementationNotes: { type: "string" },
      xpReward: { type: "number" },
    },
    required: [
      "id",
      "prompt",
      "acceptedAnswers",
      "hint",
      "explanation",
      "sourceExcerpt",
      "learningObjective",
      "difficulty",
      "relatedElementId",
      "implementationNotes",
      "xpReward",
    ],
  };

  const level = {
    type: "object",
    additionalProperties: false,
    properties: {
      levelNumber: { type: "number" },
      objective: { type: "string" },
      settingDescription: { type: "string" },
      layoutDescription: { type: "string" },
      entryCondition: { type: "string" },
      exitCondition: { type: "string" },
      linkedElementIds: {
        type: "array",
        items: { type: "string" },
      },
      playerActions: {
        type: "array",
        items: { type: "string" },
      },
      successCriteria: {
        type: "array",
        items: { type: "string" },
      },
      failureState: { type: "string" },
      developerNotes: {
        type: "array",
        items: { type: "string" },
      },
      questions: {
        type: "array",
        items: question,
        minItems: 1,
        maxItems: 1,
      },
      rewardItem: { type: "string" },
      xpReward: { type: "number" },
      unlocks: {
        type: "array",
        items: { type: "string" },
      },
    },
    required: [
      "levelNumber",
      "objective",
      "settingDescription",
      "layoutDescription",
      "entryCondition",
      "exitCondition",
      "linkedElementIds",
      "playerActions",
      "successCriteria",
      "failureState",
      "developerNotes",
      "questions",
      "rewardItem",
      "xpReward",
      "unlocks",
    ],
  };

  return {
    type: "object",
    additionalProperties: false,
    properties: {
      rooms: {
        type: "array",
        minItems: 1,
        maxItems: 1,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            id: { type: "string" },
            roomId: { type: "string" },
            subject: { type: "string" },
            chapter: { type: "string" },
            topic: { type: "string" },
            theme: { type: "string" },
            description: { type: "string" },
            storyIntro: { type: "string" },
            imagePrompt: { type: "string" },
            narrationScript: { type: "string" },
            finalEscapeCondition: { type: "string" },
            levels: {
              type: "array",
              items: level,
              minItems: 6,
              maxItems: 6,
            },
          },
          required: [
            "id",
            "roomId",
            "subject",
            "chapter",
            "topic",
            "theme",
            "description",
            "storyIntro",
            "imagePrompt",
            "narrationScript",
            "finalEscapeCondition",
            "levels",
          ],
        },
      },
    },
    required: ["rooms"],
  };
}

function writeJson(response, statusCode, body) {
  response.writeHead(statusCode, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

function parseStructuredAnswerCheck(data) {
  const outputText = extractOutputText(data);
  const parsed = JSON.parse(outputText);

  return {
    correct: parsed.correct === true,
    confidence:
      typeof parsed.confidence === "number"
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0,
    reason:
      typeof parsed.reason === "string" && parsed.reason.trim().length > 0
        ? parsed.reason.trim()
        : "AI answer check completed.",
  };
}

function extractOutputText(data) {
  if (typeof data.output_text === "string" && data.output_text.trim().length > 0) {
    return data.output_text;
  }

  for (const item of data.output ?? []) {
    for (const content of item.content ?? []) {
      if (typeof content.text === "string" && content.text.trim().length > 0) {
        return content.text;
      }
    }
  }

  throw new Error("OpenAI response did not include structured output text.");
}

function parseErrorMessage(responseText) {
  try {
    const data = JSON.parse(responseText);
    const message = data?.error?.message ?? data?.error;

    return typeof message === "string" && message.trim().length > 0
      ? message.trim()
      : null;
  } catch {
    return responseText.trim().length > 0 ? responseText.trim() : null;
  }
}

function isExactAcceptedAnswer(submittedAnswer, acceptedAnswers) {
  const normalizedSubmitted = normalizeAnswer(submittedAnswer);

  return acceptedAnswers.some(
    (acceptedAnswer) => normalizeAnswer(acceptedAnswer) === normalizedSubmitted,
  );
}

function normalizeAnswer(answer) {
  return String(answer).trim().toLocaleLowerCase();
}

function isConfiguredSecret(value) {
  if (!value) {
    return false;
  }

  const normalized = value.trim().toLocaleLowerCase();

  return (
    normalized.length > 0 &&
    !normalized.startsWith("replace_with_") &&
    !normalized.includes("your_")
  );
}

function loadDotEnv() {
  for (const fileName of [".env.local", ".env"]) {
    if (!existsSync(fileName)) {
      continue;
    }

    const lines = readFileSync(fileName, "utf8").split(/\r?\n/);

    for (const line of lines) {
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }

      const separatorIndex = trimmed.indexOf("=");

      if (separatorIndex <= 0) {
        continue;
      }

      const key = trimmed.slice(0, separatorIndex).trim();
      const value = trimmed
        .slice(separatorIndex + 1)
        .trim()
        .replace(/^["']|["']$/g, "");

      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  }
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let rawBody = "";

    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      rawBody += chunk;
    });
    request.on("end", () => {
      try {
        resolve(rawBody ? JSON.parse(rawBody) : {});
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}
