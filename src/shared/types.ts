export type Difficulty = "Easy" | "Medium" | "Hard" | "Mixed";

export type NotesBankItem = {
  id: string;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: Difficulty;
  content: string;
};

export type NoteRoomPlanHint = {
  noteId: string;
  subject: string;
  topic: string;
  environmentConcept: string;
  visualStyle: string;
  vocabulary: string[];
  peoplePlaces: string[];
  formulas: string[];
  processes: string[];
  clueObjectIdeas: string[];
  decorativeObjectIdeas: string[];
  roomZones: string[];
  levelTheme: string;
};

export type SelectedNotesPayload = {
  mode: "same-subject" | "mixed-subject";
  selectedNotes: NotesBankItem[];
  roomPlanHints?: NoteRoomPlanHint[];
};

export type GeneratedRoom = {
  roomId: string;
  subject: string;
  chapter: string;
  topic: string;
  theme: string;
  storyIntro: string;
  levels: Level[];
  finalEscapeCondition: string;
};

export type Level = {
  levelNumber: 1 | 2 | 3 | 4;
  objective: string;
  questions: Question[];
  rewardItem: string;
  xpReward?: number;
  unlocks: string[];
};

export type Question = {
  id: string;
  prompt: string;
  acceptedAnswers: string[];
  hint: string;
  explanation: string;
  xpReward?: number;
  objectType?: string;
  interactionType?: "lock" | "dial" | "mix" | "classify" | "arrange" | "calibrate" | "inspect" | string;
  roomObjectLabel?: string;
  clueText?: string;
  rewardItem?: string;
  puzzleRole?: "obstacle" | "key" | "final" | string;
  visualHint?: string;
};

export type RoomResultStatus = "completed" | "failed";

export type RoomResult = {
  playerName?: string;
  roomId: string;
  roomTheme: string;
  status: RoomResultStatus;
  livesRemaining: number;
  guideCallsUsed: number;
  roomsCompleted: string[];
  inventory: string[];
  timeTakenSeconds: number;
  completedAt: string;
};

export type GameResult = RoomResult;
