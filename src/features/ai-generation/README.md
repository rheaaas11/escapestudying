# AI Room Generation

`generateRoomsFromNotes` turns a `SelectedNotesPayload` into valid `generated-rooms.json` data.

## Room Count

The generator returns between 1 and 5 rooms.

- Compact OpenAI generation is now the default API path. It generates one room per selected note, capped at 4 rooms by default.
- The cap can be changed with `maxRooms`.
- Full OpenAI generation can still use the older content-density room count with `detailLevel: "full-openai"`.
- Mock fallback uses the same requested room count as the active path.

## Compact OpenAI Generation

When an API key is provided and `forceMock` is not set, the default behavior is `detailLevel: "compact-openai"`.

Compact OpenAI generation avoids one huge API response by:

- generating one room per selected note,
- defaulting compact room calls to `gpt-5.4-mini` for faster structured responses unless `model` is provided,
- computing each room's level count from that note's length and difficulty,
- computing each level's question count from that note's length and difficulty,
- sending a compact note context instead of the full raw note when the note is very large,
- validating each generated room independently,
- stitching `roomLinks` locally after all rooms are generated.

Useful options:

```ts
generateRoomsFromNotes(payload, {
  apiKey,
  detailLevel: "compact-openai",
  maxRooms: 4,
  maxLevelsPerRoom: 6,
  maxQuestionsPerLevel: 5,
  maxQuestionSlotsPerRoom: 12,
  maxInputCharsPerRoom: 6000,
  openAIRequestTimeoutMs: 28000,
  openAIMaxRetries: 2,
});
```

These options are caps, not fixed counts. The actual level and question counts are still computed from the input note length and difficulty.

`maxQuestionSlotsPerRoom` is a response-size guardrail, not a fixed question count. The generator first estimates `levels` and `questionsPerLevel` from note length and difficulty, then ensures `levels * questionsPerLevel` stays within this per-room budget. This prevents oversized OpenAI room requests from running long enough to hit connection resets.

If a compact OpenAI request times out, is reset, or receives a retryable API status, the module retries the same room with a smaller dynamic budget and a shorter compact note context. The fallback to deterministic generation is used only after the retry budget is exhausted or the response is non-retryably invalid.

## Dynamic Levels

Each generated room now contains 3 to 8 internal levels. The level count starts from 4, adjusts for note length and difficulty, and is clamped so rooms stay playable:

- Short Easy notes can produce 3 levels.
- Typical Medium notes usually produce around 4 levels.
- Long Hard or Mixed notes can produce more than 4 levels, capped at 8.

In compact OpenAI mode, `maxLevelsPerRoom` defaults to 6 to keep API responses smaller. Passing a higher cap allows longer notes to generate up to 8 levels.

Levels are linked linearly. Each level includes a setting description, entry condition, exit condition, linked gameplay element IDs, questions, rewards, and unlocks.

Each level also includes implementation-ready design details:

- `layoutDescription`
- `playerActions`
- `successCriteria`
- `failureState`
- `developerNotes`

## Room Maps And Links

Generated rooms include structured gameplay maps so the game can explain how the room works, not only what questions it asks.

Each room includes:

- `roomMap.overview`
- `roomMap.layout`
- `roomMap.elements`
- `roomMap.elementConnections`
- `roomMap.implementationNotes`
- `levelLinks`

Room elements describe gameplay props such as entry locks, clue objects, puzzle locks, reward items, NPC guidance, and final exits. Element connections use relationships such as `reveals`, `guides`, `unlocks`, and `rewards` to describe how the props connect. Level links describe how each level unlocks the next.

`roomMap.layout` is intended for the game implementer. It describes the entry area, exit area, visual style, traversal path, level zones, spatial relationships between zones, and the room interaction model.

Questions are also implementation-ready. Each level contains 3 to 7 questions, with the exact count computed from note length and difficulty. Each question includes accepted answers, hint, explanation, source excerpt, learning objective, difficulty, related element ID, implementation notes, and XP reward.

Question prompts are concept-only. They should test definitions, equations, relationships, comparisons, conditions, and applications from the selected note content. They should not ask about authors, page numbers, source excerpts, note metadata, which chapter to open, which topic controls a room, or raw note fragments. `sourceExcerpt` remains available as grounding metadata, but the player-facing `prompt` should read like a clean learning question.

The top-level generation result also includes `roomLinks`, which connects generated rooms to each other in a linear escape-game flow.

## Game Worlds

Rooms should feel like game worlds first and study cards second. The generator chooses a theme from the subject, topic, chapter, and extracted content. The built-in examples are:

- Biology-like content can become a Mutant Lab.
- History-like content can become a Time-Travel Trial.
- Math-like content can become a Dungeon Puzzle.
- Economics-like content can become a Collapsing City.
- Literature-like content can become a Haunted Library.

These are examples, not limits. If the note content points somewhere more interesting, the generator should choose the better world and make the `theme`, `storyIntro`, `finalEscapeCondition`, `imagePrompt`, `narrationScript`, and `npc` match it.

## Required Image Prompts

`imagePrompt` is required on every generated room. The OpenAI prompt, TypeScript contract, mock fallback, and validation all treat image prompt generation as mandatory. If an AI response omits `imagePrompt`, the response is rejected and the mock fallback is used.

The prompt is intended for later `gpt-image-2` use, but this file only creates the prompt text. It does not call an image API.

## Required Narration And NPC

`narrationScript` is required on every room and remains available for existing consumers. It is generated from the structured `narration.roomIntro` cue.

Every room also includes structured ElevenLabs-ready narration:

- `narration.roomIntro`
- `narration.roomComplete`
- `narration.levelTransitions`
- `narration.implementationNotes`

Each room also requires an `npc` object with:

- `name`
- `role`
- `description`
- `narrationScript`
- `avatarId`
- `avatarImagePath`
- `avatarAltText`
- `dialogue`

`npc.dialogue` contains `roomIntro`, one per-level dialogue set with `intro`, `hint`, `success`, and `failure`, and `roomComplete`.

Every narration cue includes `elevenLabsModel: "eleven_v3"`, `text`, `voiceDirection`, trigger metadata, and implementation notes. The generator only creates script text and voice directions; it does not call ElevenLabs, generate audio, or return audio URLs.

NPC identities are restricted to generated avatar assets from `public/assets/npcs/<subject>/`, surfaced through `src/shared/npcAvatars.ts`. OpenAI is prompted with the allowed avatar choices for each subject, and the final output is locally rewritten and validated so `npc.name`, role, description, cue speaker names, and avatar asset paths match one allowed subject avatar exactly. If a subject has no generated avatar assets, generation fails instead of inventing an NPC.

## Mock Fallback

The mock fallback runs when:

- no API key is provided,
- `forceMock: true` is passed,
- the AI request fails,
- or the AI returns invalid room JSON.

The fallback is deterministic and local. It uses the imported selected notes to:

- estimate the same 1-to-5 room count,
- choose a game-world theme from the note subject or extracted keywords,
- reuse matching static mock questions when available while refreshing the room world,
- create valid themed rooms for any extra note content,
- generate 3 to 8 linked levels per room,
- generate 3 to 7 detailed questions per level based on note length and difficulty,
- include room layouts, level implementation notes, accepted answers, hints, explanations, source excerpts, learning objectives, XP rewards, reward items, unlocks, room maps, element connections, level links, final escape conditions, mandatory `imagePrompt` values, mandatory room `narrationScript`, structured `narration`, NPC narration, and per-level NPC dialogue.

This means demos work without paid keys, network access, a backend, or a shared repo.

## API Key

For quick local browser demos, pass an API key into `generateRoomsFromNotes(payload, { apiKey })` or use `VITE_OPENAI_API_KEY`.

For safer demos, keep the key out of the browser and call this function from a local-only Node script or a local API route. The mock fallback is the default path when no key exists.
