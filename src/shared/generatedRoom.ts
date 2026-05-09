export type GeneratedQuestion = {
  id?: string;
  type?: "multiple-choice" | "short-answer" | "text" | string;
  prompt?: string;
  question?: string;
  text?: string;
  options?: string[];
  choices?: string[];
  answer?: string | string[];
  correctAnswer?: string | string[];
  acceptedAnswers?: readonly string[];
  acceptableAnswers?: readonly string[];
  hint?: string;
  hints?: string[];
  sourceExcerpt?: string;
  learningObjective?: string;
  relatedElementId?: string;
  xp?: number;
  xpReward?: number;
  explanation?: string;
  objectType?: string;
  interactionType?: "lock" | "dial" | "mix" | "classify" | "arrange" | "calibrate" | "inspect" | string;
  roomObjectLabel?: string;
  clueText?: string;
  rewardItem?: string;
  puzzleRole?: "obstacle" | "key" | "final" | string;
  visualHint?: string;
  [key: string]: unknown;
};

export type GeneratedLevel = {
  id?: string;
  levelNumber?: number;
  title?: string;
  name?: string;
  objective?: string;
  rewardItem?: string;
  reward?: string;
  xpReward?: number;
  unlocks?: string[];
  questions?: GeneratedQuestion[];
  [key: string]: unknown;
};

export type GeneratedRoomMapElement = {
  id?: string;
  name?: string;
  type?: string;
  scope?: string;
  levelNumber?: number | null;
  description?: string;
  gameplayPurpose?: string;
  relatedQuestionIds?: string[];
  [key: string]: unknown;
};

export type GeneratedRoomMap = {
  overview?: string;
  layout?: string;
  elements?: GeneratedRoomMapElement[];
  elementConnections?: unknown[];
  implementationNotes?: string;
  [key: string]: unknown;
};

export type GeneratedRoom = {
  id?: string | number;
  roomId?: string | number;
  name?: string;
  title?: string;
  theme?: string;
  description?: string;
  storyIntro?: string;
  intro?: string;
  subject?: string;
  chapter?: string | number;
  topic?: string;
  levels?: GeneratedLevel[];
  finalEscapeCondition?: string;
  roomStyle?: string;
  aestheticPrompt?: string;
  templateId?: string;
  roomMap?: GeneratedRoomMap;
  [key: string]: unknown;
};

export type RoomImportSource =
  | { type: "mock"; fileName: "mockGeneratedRooms.json" }
  | { type: "file"; fileName: string };

export function parseGeneratedRoomsJson(jsonText: string): GeneratedRoom[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }

  const rooms = extractGeneratedRooms(parsed);

  const invalidIndex = rooms.findIndex(
    (room) => typeof room !== "object" || room === null || Array.isArray(room),
  );

  if (invalidIndex !== -1) {
    throw new Error(`Room at index ${invalidIndex} must be a JSON object.`);
  }

  return rooms as GeneratedRoom[];
}

function extractGeneratedRooms(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) {
    return parsed;
  }

  if (isObject(parsed)) {
    if (Array.isArray(parsed.rooms)) {
      return parsed.rooms;
    }

    if (isObject(parsed.output) && Array.isArray(parsed.output.rooms)) {
      return parsed.output.rooms;
    }
  }

  throw new Error(
    "The room file must contain a JSON array, a rooms array, or an output.rooms array.",
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
