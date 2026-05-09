# Person 3 Gameplay Engine

Standalone React + Vite + TypeScript app for the study escape room gameplay engine.

## Run

```bash
npm install
npm run dev
```

Open the local Vite URL, usually `http://127.0.0.1:5173/`.

## Optional API Features

Do not put API keys in the React frontend. Run the local API proxy in a second
terminal instead:

```bash
cp .env.example .env
npm run api-server
```

Put your real keys in `.env`. The local API server loads `.env` automatically,
and `.env` is ignored by git.

Optional environment variables:

- `OPENAI_API_KEY`: enables AI-assisted semantic answer grading and realtime voice answers.
- `OPENAI_ANSWER_MODEL`: defaults to `gpt-5.2` for short-answer grading.
- `OPENAI_REALTIME_TRANSCRIPTION_MODEL`: defaults to `gpt-realtime-whisper` for live speech-to-text.
- `OPENAI_REALTIME_TRANSCRIPTION_LANGUAGE`: defaults to `en`.
- `OPENAI_REALTIME_TRANSCRIPTION_PROMPT`: optional vocabulary guidance. Leave blank for `gpt-realtime-whisper` unless you have verified prompt support for the selected model.
- `ELEVENLABS_VOICE_ID`: voice to use for guide narration.
- `ELEVENLABS_MODEL_ID`: defaults to `eleven_flash_v2_5` for quick gameplay narration.

Room generation also works in the browser. It uses deterministic local fallback
when no generation key is available. If you deliberately set
`VITE_OPENAI_API_KEY`, uploaded notes can be sent to OpenAI from the Vite client;
for production, move that call behind the local API proxy before using real keys.

The game checks answers exactly first. If an exact match fails and the proxy has
`OPENAI_API_KEY`, it asks the AI grader whether the answer is semantically close
enough. If the proxy or key is unavailable, the quiz falls back to exact matching.

The "Speak Answer" button requests microphone access, asks the local API proxy
for a short-lived OpenAI Realtime transcription client secret, then streams the
student's microphone audio over WebRTC. The React app never receives the real
`OPENAI_API_KEY`; keep it only in `.env` on the server side.

The game will also try ElevenLabs for guide speech. If that key is missing, it
falls back to the browser's built-in speech voice.

## What This Builds

- Uploads PDF notes, extracts study chunks, and turns the selected chunks into
  generated escape-room campaigns.
- Imports `generated-rooms.json`, or falls back to `src/shared/mockGeneratedRooms.json`.
- Shows built-in subject environments plus a generated campaign after upload.
- Supports dynamic generated room levels and question counts.
- Uses detailed room maps, element links, level links, narration cues, and NPC
  dialogue from the generator output when available.
- Restricts generated NPCs to the subject avatar assets in `public/assets/npcs/`.
- Tracks lives, AI guide calls, inventory rewards, room completion/failure, and timer.
- Shows a themed AI guide character panel when the player spends a life.
- Lets students speak answers with OpenAI realtime speech-to-text.
- Shows a 3D-styled virtual room scene instead of a dashboard layout.
- Exports `game-result.json` as a room completion result.

## Not Included

- Image generation
- AR
- Leaderboard storage/management
- XP, points, or high-score systems
