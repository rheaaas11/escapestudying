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
  imagePrompt: string;
  narrationScript: string;
  narration: RoomNarration;
  npc: RoomNpc;
  levels: Level[];
  roomMap: RoomMap;
  levelLinks: LevelLink[];
  finalEscapeCondition: string;
};

export type RoomNpc = {
  name: string;
  role: string;
  description: string;
  narrationScript: string;
  avatarId: string;
  avatarImagePath: string;
  avatarAltText: string;
  dialogue: RoomNpcDialogue;
};

export type NarrationCue = {
  id: string;
  speaker: "narrator" | "npc";
  speakerName: string;
  trigger:
    | "room-intro"
    | "room-complete"
    | "level-intro"
    | "level-hint"
    | "level-success"
    | "level-failure"
    | "level-transition";
  levelNumber?: LevelNumber | null;
  relatedElementId?: string | null;
  text: string;
  voiceDirection: string;
  elevenLabsModel: "eleven_v3";
  implementationNotes: string;
};

export type RoomNarration = {
  roomIntro: NarrationCue;
  roomComplete: NarrationCue;
  levelTransitions: NarrationCue[];
  implementationNotes: string[];
};

export type RoomNpcDialogue = {
  roomIntro: NarrationCue;
  levels: RoomNpcLevelDialogue[];
  roomComplete: NarrationCue;
};

export type RoomNpcLevelDialogue = {
  levelNumber: LevelNumber;
  intro: NarrationCue;
  hint: NarrationCue;
  success: NarrationCue;
  failure: NarrationCue;
};

export type Level = {
  levelNumber: LevelNumber;
  objective: string;
  settingDescription: string;
  layoutDescription: string;
  entryCondition: string;
  exitCondition: string;
  linkedElementIds: string[];
  playerActions: string[];
  successCriteria: string[];
  failureState: string;
  developerNotes: string[];
  questions: Question[];
  rewardItem: string;
  xpReward: number;
  unlocks: string[];
};

export type LevelNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type RoomMap = {
  overview: string;
  layout: RoomLayout;
  elements: RoomElement[];
  elementConnections: ElementConnection[];
  implementationNotes: string[];
};

export type RoomLayout = {
  overview: string;
  entryArea: string;
  exitArea: string;
  visualStyle: string;
  traversalPath: string[];
  zones: RoomZone[];
  spatialRelationships: SpatialRelationship[];
  interactionModel: string;
};

export type RoomZone = {
  id: string;
  name: string;
  levelNumber?: LevelNumber | null;
  purpose: string;
  visualDescription: string;
  placement: string;
  interactableElementIds: string[];
};

export type SpatialRelationship = {
  fromZoneId: string;
  toZoneId: string;
  relationship: "adjacent-to" | "leads-to" | "contains" | "overlooks";
  requiredUnlockElementId?: string | null;
  description: string;
};

export type RoomElement = {
  id: string;
  name: string;
  type: RoomElementType;
  scope: "room" | "level";
  levelNumber?: LevelNumber | null;
  description: string;
  gameplayPurpose: string;
  relatedQuestionIds: string[];
};

export type RoomElementType =
  | "entry-lock"
  | "clue-object"
  | "puzzle-lock"
  | "reward-item"
  | "npc-guide"
  | "exit-gate";

export type ElementConnection = {
  fromElementId: string;
  toElementId: string;
  relationship: "reveals" | "guides" | "unlocks" | "rewards";
  description: string;
};

export type LevelLink = {
  fromLevelNumber: LevelNumber;
  toLevelNumber: LevelNumber;
  requiredElementId: string;
  unlockCondition: string;
  transitionDescription: string;
};

export type RoomLink = {
  fromRoomId: string;
  toRoomId: string;
  requiredRoomCompletion: string;
  transitionDescription: string;
};

export type Question = {
  id: string;
  prompt: string;
  acceptedAnswers: string[];
  hint: string;
  explanation: string;
  sourceExcerpt: string;
  learningObjective: string;
  difficulty: "Easy" | "Medium" | "Hard";
  relatedElementId?: string | null;
  implementationNotes: string;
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
