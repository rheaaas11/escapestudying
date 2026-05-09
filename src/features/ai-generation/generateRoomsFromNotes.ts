import mockGeneratedRoomsJson from "../../shared/mockGeneratedRooms.json";
import { getNpcAvatarsForSubject, selectNpcAvatar } from "../../shared/npcAvatars";
import type { NpcAvatar } from "../../shared/npcAvatars";
import type {
  ElementConnection,
  GeneratedRoom,
  Level,
  LevelLink,
  LevelNumber,
  NarrationCue,
  NotesBankItem,
  Question,
  RoomElement,
  RoomLayout,
  RoomLink,
  RoomNarration,
  RoomNpc,
  RoomZone,
  SelectedNotesPayload,
  SpatialRelationship,
} from "../../shared/types";

export type GenerateRoomsOptions = {
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  forceMock?: boolean;
  detailLevel?: "compact-openai" | "full-openai";
  maxRooms?: number;
  maxLevelsPerRoom?: number;
  maxQuestionsPerLevel?: number;
  maxQuestionSlotsPerRoom?: number;
  maxInputCharsPerRoom?: number;
  openAIRequestTimeoutMs?: number;
  openAIMaxRetries?: number;
};

export type GeneratedRoomsResult = {
  rooms: GeneratedRoom[];
  roomCount: number;
  roomLinks: RoomLink[];
  source: "openai" | "mock-fallback";
  fallbackReason?: string;
};

type OpenAIGenerationOptions = {
  apiKey: string;
  model: string;
  fetchImpl: typeof fetch;
  detailLevel: "compact-openai" | "full-openai";
  maxRooms?: number;
  maxLevelsPerRoom?: number;
  maxQuestionsPerLevel?: number;
  maxQuestionSlotsPerRoom?: number;
  maxInputCharsPerRoom?: number;
  openAIRequestTimeoutMs?: number;
  openAIMaxRetries?: number;
};

type GenerationSizingOptions = {
  maxLevelsPerRoom?: number;
  maxQuestionsPerLevel?: number;
};

type RoomGenerationTarget = {
  note: NotesBankItem;
  roomIndex: number;
  levelCount: number;
  questionsPerLevel: number;
};

type RoomWorld = {
  theme: string;
  setting: string;
  conflict: string;
  escapeMechanism: string;
  visualMotifs: string[];
  npcName: string;
  npcRole: string;
  npcDescription: string;
  npcAvatarId?: string;
  npcAvatarImagePath?: string;
  npcAvatarAltText?: string;
};

type LearningPoint = {
  concept: string;
  answer: string;
  alternateAnswers: string[];
  sourceExcerpt: string;
};

const DEFAULT_MODEL = "gpt-5.5";
const DEFAULT_COMPACT_MODEL = "gpt-5.4-mini";
const MIN_ROOMS = 1;
const MAX_ROOMS = 5;
const MIN_LEVELS_PER_ROOM = 3;
const MAX_LEVELS_PER_ROOM = 8;
const MIN_QUESTIONS_PER_LEVEL = 3;
const MAX_QUESTIONS_PER_LEVEL = 7;
const QUESTIONS_PER_MOCK_LEVEL = 5;
const DEFAULT_COMPACT_MAX_ROOMS = 4;
const DEFAULT_COMPACT_MAX_LEVELS_PER_ROOM = 6;
const DEFAULT_COMPACT_MAX_QUESTIONS_PER_LEVEL = 5;
const DEFAULT_COMPACT_MAX_QUESTION_SLOTS_PER_ROOM = 12;
const DEFAULT_COMPACT_INPUT_CHARS_PER_ROOM = 6000;
const MIN_COMPACT_INPUT_CHARS_PER_ROOM = 1200;
const DEFAULT_OPENAI_REQUEST_TIMEOUT_MS = 28_000;
const DEFAULT_OPENAI_MAX_RETRIES = 2;
const OPENAI_RETRY_BUDGET_DECAY = 0.7;
const ELEVENLABS_MODEL = "eleven_v3";
const LEVEL_NUMBER_VALUES = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const ROOM_ELEMENT_TYPES = [
  "entry-lock",
  "clue-object",
  "puzzle-lock",
  "reward-item",
  "npc-guide",
  "exit-gate",
] as const;
const ELEMENT_RELATIONSHIPS = ["reveals", "guides", "unlocks", "rewards"] as const;
const SPATIAL_RELATIONSHIPS = ["adjacent-to", "leads-to", "contains", "overlooks"] as const;
const LAYOUT_ROUTE_ANCHORS = ["entryArea", "exitArea"] as const;
const NARRATION_SPEAKERS = ["narrator", "npc"] as const;
const NARRATION_TRIGGERS = [
  "room-intro",
  "room-complete",
  "level-intro",
  "level-hint",
  "level-success",
  "level-failure",
  "level-transition",
] as const;
const NON_LEARNING_SENTENCE_PATTERNS = [
  /\[page\s*\d+\]/i,
  /\bphysics\s+sun\s+yu\s+chieh\b/i,
  /\bthese notes\b/i,
  /\bwatching lectures\b/i,
  /\bsummary of the .* syllabus\b/i,
  /\bnot in syllabus\b/i,
  /\bfor those wondering\b/i,
  /\binsert joke\b/i,
  /\bpick your poison\b/i,
  /\buseless and unnecessary\b/i,
] as const;
const NON_CONCEPT_PROMPT_PATTERNS = [
  /\[page\s*\d+\]/i,
  /\bpage\s*\d+\b/i,
  /\bauthor\b/i,
  /\bwho wrote\b/i,
  /\bsun\s+yu\s+chieh\b/i,
  /\bsource\s+fragment\b/i,
  /\bsource\s+excerpt\b/i,
  /\bexcerpt\b/i,
  /\bclue\s+scan\b/i,
  /\bwhich\s+chapter\b/i,
  /\bwhich\s+topic\s+controls\b/i,
  /\bknowledge\s+bank\b/i,
  /\bname one core term\b/i,
  /\bname one key term\b/i,
  /\bvisible prop\b/i,
  /\bwhat should the player learn\b/i,
  /\bmetadata\b/i,
  /\bselected note\b/i,
  /\bnote content\b/i,
] as const;

const STATIC_MOCK_ROOMS = mockGeneratedRoomsJson as GeneratedRoom[];

const SUBJECT_WORLD_PRESETS: Record<string, RoomWorld> = {
  physics: {
    theme: "Orbital Physics Station",
    setting: "a rotating space station where every lock obeys motion, energy, fields, and waves",
    conflict: "the station's guidance systems are drifting until the physics clues are recalibrated",
    escapeMechanism: "Mission Vector Beacon",
    visualMotifs: ["orbit paths", "force arrows", "wave displays", "glowing instrument panels"],
    npcName: "Commander Vega Arc",
    npcRole: "Orbital Mechanics Astronaut",
    npcDescription: "A calm mission commander who explains motion, forces, and trajectories like flight plans.",
  },
  biology: {
    theme: "Mutant Lab",
    setting: "a neon containment lab where living specimens are changing too fast",
    conflict: "the growth chambers are mutating every clue into a new biological puzzle",
    escapeMechanism: "Gene-Lock Override",
    visualMotifs: ["glowing cells", "specimen tanks", "DNA keypads", "biohazard puzzle doors"],
    npcName: "Dr. Nova Splice",
    npcRole: "Mutant Lab Guide",
    npcDescription: "A fast-talking scientist who treats every correct answer like a successful experiment.",
  },
  mathematics: {
    theme: "Dungeon Puzzle",
    setting: "an ancient dungeon whose stone doors only open for solved patterns",
    conflict: "number runes are rearranging the corridors into unsolved traps",
    escapeMechanism: "Proof-forged Gate Key",
    visualMotifs: ["number runes", "stone equation locks", "grid floors", "torchlit puzzle gates"],
    npcName: "Sir Equalis",
    npcRole: "Dungeon Puzzle Keeper",
    npcDescription: "A dramatic puzzle knight who guards the dungeon gates with balanced equations.",
  },
  math: {
    theme: "Dungeon Puzzle",
    setting: "an ancient dungeon whose stone doors only open for solved patterns",
    conflict: "number runes are rearranging the corridors into unsolved traps",
    escapeMechanism: "Proof-forged Gate Key",
    visualMotifs: ["number runes", "stone equation locks", "grid floors", "torchlit puzzle gates"],
    npcName: "Sir Equalis",
    npcRole: "Dungeon Puzzle Keeper",
    npcDescription: "A dramatic puzzle knight who guards the dungeon gates with balanced equations.",
  },
  history: {
    theme: "Time-Travel Trial",
    setting: "a broken courtroom outside time where historical evidence appears as portals",
    conflict: "the timeline is on trial and every wrong answer creates a paradox",
    escapeMechanism: "Chrono-Verdict Seal",
    visualMotifs: ["time portals", "floating evidence", "clockwork witness stands", "timeline maps"],
    npcName: "Judge Tempo",
    npcRole: "Time-Travel Trial Arbiter",
    npcDescription: "A stern but theatrical judge who demands evidence before the timeline collapses.",
  },
  economics: {
    theme: "Collapsing City",
    setting: "a city where markets, banks, and transit systems are failing in real time",
    conflict: "economic shocks are cracking the streets and draining the city budget",
    escapeMechanism: "Stability Beacon",
    visualMotifs: ["tilting skyscrapers", "market graphs", "supply crates", "emergency budget panels"],
    npcName: "Mayor Ledger",
    npcRole: "Collapsing City Coordinator",
    npcDescription: "A frantic city leader trying to keep markets, bridges, and budgets from falling apart.",
  },
  literature: {
    theme: "Haunted Library",
    setting: "a candlelit library where books whisper clues and characters refuse to stay on the page",
    conflict: "unfinished stories are haunting the shelves until their meanings are solved",
    escapeMechanism: "Final Chapter Key",
    visualMotifs: ["floating books", "ink shadows", "secret shelves", "glowing manuscript clues"],
    npcName: "Madam Quill",
    npcRole: "Haunted Library Curator",
    npcDescription: "A mysterious librarian who hears plot twists whispering from the shelves.",
  },
  english: {
    theme: "Haunted Library",
    setting: "a candlelit library where books whisper clues and characters refuse to stay on the page",
    conflict: "unfinished stories are haunting the shelves until their meanings are solved",
    escapeMechanism: "Final Chapter Key",
    visualMotifs: ["floating books", "ink shadows", "secret shelves", "glowing manuscript clues"],
    npcName: "Madam Quill",
    npcRole: "Haunted Library Curator",
    npcDescription: "A mysterious librarian who hears plot twists whispering from the shelves.",
  },
  chemistry: {
    theme: "Reactor Lab",
    setting: "a volatile reactor lab full of fizzing samples and locked safety consoles",
    conflict: "unstable reactions are scrambling the lab's emergency shutdown codes",
    escapeMechanism: "Catalyst Core Override",
    visualMotifs: ["glowing beakers", "crystal lattices", "reaction tubes", "safety console locks"],
    npcName: "Professor Flux",
    npcRole: "Reactor Lab Safety Chief",
    npcDescription: "An excitable chemist who cheers when players stabilize a dangerous-looking reaction.",
  },
};

type WorldPresetRule = { keywords: string[]; world: RoomWorld };

const SUBJECT_TOPIC_WORLD_PRESETS: Record<string, WorldPresetRule[]> = {
  physics: [
    {
      keywords: [
        "measurement",
        "measurements",
        "unit",
        "units",
        "uncertainty",
        "uncertainties",
        "kinematics",
        "scalar",
        "vector",
        "projectile",
      ],
      world: {
        ...SUBJECT_WORLD_PRESETS.physics,
        theme: "Vector Calibration Bay",
        setting:
          "a precision calibration bay where rulers, timers, projectile tracks, and vector displays form the escape path",
        conflict:
          "faulty measurements and drifting vector readouts are causing every motion gate to misreport its values",
        escapeMechanism: "Calibration Vector Key",
        visualMotifs: [
          "vernier scale doors",
          "uncertainty gauges",
          "projectile arcs",
          "velocity-time graph windows",
        ],
      },
    },
    {
      keywords: [
        "dynamics",
        "force",
        "forces",
        "newton",
        "momentum",
        "impulse",
        "collision",
        "collisions",
        "hooke",
        "upthrust",
        "viscous",
        "equilibrium",
        "moment",
        "torque",
        "work",
        "power",
      ],
      world: {
        ...SUBJECT_WORLD_PRESETS.physics,
        theme: "Force Reactor Workshop",
        setting:
          "a heavy engineering workshop of force rigs, spring launchers, pressure tanks, and momentum rails",
        conflict:
          "the reactor's force balance has failed, leaving springs, moments, and collisions out of alignment",
        escapeMechanism: "Equilibrium Reactor Core",
        visualMotifs: [
          "force-vector cranes",
          "spring energy cells",
          "collision rails",
          "moment balance arms",
        ],
      },
    },
    {
      keywords: [
        "circular",
        "gravity",
        "gravitational",
        "orbit",
        "orbits",
        "oscillation",
        "oscillations",
        "shm",
        "resonance",
        "damping",
        "wave",
        "waves",
        "stationary",
        "superposition",
        "polarisation",
      ],
      world: {
        ...SUBJECT_WORLD_PRESETS.physics,
        theme: "Resonance Orbit Observatory",
        setting:
          "a rotating observatory where orbital models, pendulums, wave tanks, and resonance chambers surround the player",
        conflict:
          "the observatory is resonating at the wrong frequency and dragging orbital instruments out of phase",
        escapeMechanism: "Resonance Orbit Beacon",
        visualMotifs: [
          "satellite orbit rings",
          "pendulum shadows",
          "standing wave tanks",
          "polarisation shutters",
        ],
      },
    },
    {
      keywords: [
        "electricity",
        "electric",
        "field",
        "fields",
        "quantum",
        "nuclear",
        "diffraction",
        "interference",
        "grating",
        "slit",
      ],
      world: {
        ...SUBJECT_WORLD_PRESETS.physics,
        theme: "Electromagnetic Signal Core",
        setting:
          "a shielded signal core with charged plates, field maps, diffraction screens, and quantum lock panels",
        conflict:
          "the signal core is scrambling field patterns and wave interference into unstable door codes",
        escapeMechanism: "Field Coherence Relay",
        visualMotifs: [
          "electric field lines",
          "diffraction fringes",
          "charged plate gates",
          "quantum signal panels",
        ],
      },
    },
  ],
};

const CONTENT_WORLD_PRESETS: WorldPresetRule[] = [
  {
    keywords: ["cell", "cells", "plant", "plants", "chlorophyll", "photosynthesis", "gene", "dna"],
    world: SUBJECT_WORLD_PRESETS.biology,
  },
  {
    keywords: ["equation", "linear", "algebra", "geometry", "graph", "fraction", "ratio"],
    world: SUBJECT_WORLD_PRESETS.math,
  },
  {
    keywords: ["revolution", "empire", "war", "timeline", "source", "colonial", "industrial"],
    world: SUBJECT_WORLD_PRESETS.history,
  },
  {
    keywords: ["demand", "supply", "market", "inflation", "scarcity", "trade", "budget"],
    world: SUBJECT_WORLD_PRESETS.economics,
  },
  {
    keywords: ["novel", "poem", "poetry", "character", "metaphor", "theme", "narrator"],
    world: SUBJECT_WORLD_PRESETS.literature,
  },
  {
    keywords: ["atom", "bond", "ionic", "reaction", "molecule", "acid", "alkali"],
    world: SUBJECT_WORLD_PRESETS.chemistry,
  },
];

const FALLBACK_WORLDS: RoomWorld[] = [
  {
    theme: "Astronomy Observatory",
    setting: "a star-powered observatory where constellations rearrange into clue paths",
    conflict: "the telescope has locked onto a mystery signal that must be decoded",
    escapeMechanism: "Starlight Compass",
    visualMotifs: ["star maps", "lens puzzles", "planet models", "glowing constellation locks"],
    npcName: "Captain Lumen",
    npcRole: "Observatory Signal Scout",
    npcDescription: "A calm star navigator who turns confusing notes into constellation clues.",
  },
  {
    theme: "Cyber Heist",
    setting: "a digital vault where data streams become trap corridors",
    conflict: "the security system keeps encrypting the lesson clues",
    escapeMechanism: "Root Access Cipher",
    visualMotifs: ["hologram panels", "code locks", "laser grids", "encrypted keycards"],
    npcName: "Cipher",
    npcRole: "Cyber Heist Handler",
    npcDescription: "A cool-headed hacker guide who speaks in short mission briefings.",
  },
  {
    theme: "Storm Map Station",
    setting: "a weather-control station above a map table full of moving terrain",
    conflict: "storm fronts are scattering the evidence across the room",
    escapeMechanism: "Forecast Beacon",
    visualMotifs: ["storm maps", "pressure dials", "terrain tiles", "radar puzzle screens"],
    npcName: "Mira Gale",
    npcRole: "Storm Map Operator",
    npcDescription: "A steady field operator who reads the room like a weather pattern.",
  },
];

const STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "because",
  "before",
  "between",
  "chapter",
  "content",
  "during",
  "energy",
  "forms",
  "from",
  "into",
  "more",
  "note",
  "notes",
  "often",
  "other",
  "their",
  "there",
  "these",
  "through",
  "topic",
  "usually",
  "which",
  "with",
]);

type LevelBlueprint = {
  objective: string;
  settingDescription: string;
  entryCondition: string;
  exitCondition: string;
  rewardItem: string;
  unlocks: string[];
};

export function estimateRoomCountFromNotes(notes: NotesBankItem[]): number {
  if (notes.length === 0) {
    return MIN_ROOMS;
  }

  const totalWords = notes.reduce((sum, note) => sum + countWords(note.content), 0);
  const contentBasedCount = Math.ceil(totalWords / 70);
  const noteBasedCount = notes.length;

  return clamp(Math.max(contentBasedCount, noteBasedCount), MIN_ROOMS, MAX_ROOMS);
}

function estimateTargetRoomCount(
  notes: NotesBankItem[],
  options: GenerateRoomsOptions,
): number {
  if (options.detailLevel === "full-openai") {
    return estimateRoomCountFromNotes(notes);
  }

  const maxRooms = clamp(
    options.maxRooms ?? DEFAULT_COMPACT_MAX_ROOMS,
    MIN_ROOMS,
    MAX_ROOMS,
  );

  return clamp(Math.min(notes.length, maxRooms), MIN_ROOMS, MAX_ROOMS);
}

export function estimateLevelCountFromNote(
  note: NotesBankItem,
  maxLevelsPerRoom = MAX_LEVELS_PER_ROOM,
): number {
  const wordCount = countWords(note.content);
  const lengthBonus = Math.max(0, Math.ceil((wordCount - 80) / 80));
  const difficultyAdjustment =
    note.difficulty === "Easy"
      ? -1
      : note.difficulty === "Hard" || note.difficulty === "Mixed"
        ? 1
        : 0;
  const maxLevels = clamp(maxLevelsPerRoom, MIN_LEVELS_PER_ROOM, MAX_LEVELS_PER_ROOM);

  return clamp(4 + lengthBonus + difficultyAdjustment, MIN_LEVELS_PER_ROOM, maxLevels);
}

export function estimateQuestionsPerLevelFromNote(
  note: NotesBankItem,
  maxQuestionsPerLevel = MAX_QUESTIONS_PER_LEVEL,
): number {
  const wordCount = countWords(note.content);
  const lengthBasedCount =
    wordCount < 120 ? 3 : wordCount < 280 ? 4 : wordCount < 650 ? 5 : wordCount < 1100 ? 6 : 7;
  const difficultyAdjustment = note.difficulty === "Easy" ? -1 : note.difficulty === "Hard" ? 1 : 0;
  const maxQuestions = clamp(maxQuestionsPerLevel, MIN_QUESTIONS_PER_LEVEL, MAX_QUESTIONS_PER_LEVEL);

  return clamp(lengthBasedCount + difficultyAdjustment, MIN_QUESTIONS_PER_LEVEL, maxQuestions);
}

function buildGenerationSizingOptions(options: GenerateRoomsOptions): GenerationSizingOptions {
  if (options.detailLevel === "full-openai") {
    return {
      maxLevelsPerRoom: options.maxLevelsPerRoom ?? MAX_LEVELS_PER_ROOM,
      maxQuestionsPerLevel: options.maxQuestionsPerLevel ?? MAX_QUESTIONS_PER_LEVEL,
    };
  }

  return {
    maxLevelsPerRoom: options.maxLevelsPerRoom ?? DEFAULT_COMPACT_MAX_LEVELS_PER_ROOM,
    maxQuestionsPerLevel: options.maxQuestionsPerLevel ?? DEFAULT_COMPACT_MAX_QUESTIONS_PER_LEVEL,
  };
}

export async function generateRoomsFromNotes(
  payload: SelectedNotesPayload,
  options: GenerateRoomsOptions = {},
): Promise<GeneratedRoomsResult> {
  const notes = payload.selectedNotes ?? [];
  if (notes.length === 0) {
    throw new Error("selectedNotes must contain at least one note.");
  }

  const roomCount = estimateTargetRoomCount(notes, options);
  const apiKey = options.apiKey ?? readViteApiKey();
  const sizingOptions = buildGenerationSizingOptions(options);
  const detailLevel = options.detailLevel ?? "compact-openai";

  if (options.forceMock || !apiKey) {
    const rooms = buildMockGeneratedRooms(notes, roomCount, sizingOptions);

    return {
      rooms,
      roomCount,
      roomLinks: buildRoomLinks(rooms),
      source: "mock-fallback",
      fallbackReason: options.forceMock
        ? "Mock generation was forced by options.forceMock."
        : "No API key was provided, so deterministic mock rooms were generated locally.",
    };
  }

  try {
    const rooms = await generateRoomsWithOpenAI(payload, roomCount, {
      apiKey,
      model: options.model ?? (detailLevel === "compact-openai" ? DEFAULT_COMPACT_MODEL : DEFAULT_MODEL),
      fetchImpl: options.fetchImpl ?? fetch,
      detailLevel,
      maxRooms: options.maxRooms,
      maxLevelsPerRoom: options.maxLevelsPerRoom,
      maxQuestionsPerLevel: options.maxQuestionsPerLevel,
      maxQuestionSlotsPerRoom: options.maxQuestionSlotsPerRoom,
      maxInputCharsPerRoom: options.maxInputCharsPerRoom,
      openAIRequestTimeoutMs: options.openAIRequestTimeoutMs,
      openAIMaxRetries: options.openAIMaxRetries,
    });
    const validatedRooms = validateNpcAvatarAssignments(
      attachNpcAvatarsToRooms(validateGeneratedRooms(rooms, roomCount), notes),
      notes,
    );

    return {
      rooms: validatedRooms,
      roomCount,
      roomLinks: buildRoomLinks(validatedRooms),
      source: "openai",
    };
  } catch (error) {
    const rooms = buildMockGeneratedRooms(notes, roomCount, sizingOptions);

    return {
      rooms,
      roomCount,
      roomLinks: buildRoomLinks(rooms),
      source: "mock-fallback",
      fallbackReason: `AI generation failed, so deterministic mock rooms were generated locally. ${String(error)}`,
    };
  }
}

export function buildMockGeneratedRooms(
  notes: NotesBankItem[],
  roomCount = estimateRoomCountFromNotes(notes),
  sizingOptions: GenerationSizingOptions = {},
): GeneratedRoom[] {
  if (notes.length === 0) {
    throw new Error("Cannot build mock rooms without at least one selected note.");
  }

  const safeRoomCount = clamp(roomCount, MIN_ROOMS, MAX_ROOMS);
  const rooms = Array.from({ length: safeRoomCount }, (_, index) => {
    const staticRoom = STATIC_MOCK_ROOMS[index];
    const note = notes[index % notes.length];

    if (staticRoom && isSameTopic(staticRoom, note)) {
      return applyWorldToRoom(staticRoom, note, index, sizingOptions);
    }

    return createMockRoomFromNote(note, index, sizingOptions);
  });

  return validateNpcAvatarAssignments(
    attachNpcAvatarsToRooms(validateGeneratedRooms(rooms, safeRoomCount), notes),
    notes,
  );
}

function attachNpcAvatarsToRooms(rooms: GeneratedRoom[], notes: NotesBankItem[]): GeneratedRoom[] {
  return rooms.map((room, index) => {
    const note = notes[index % notes.length];
    const avatar = selectNpcAvatar(note.subject || room.subject, getNpcAvatarSeedParts(note, index));
    if (!avatar) {
      return room;
    }

    const avatarWorld = buildAvatarRoomWorld(room, avatar);
    const dialogue = buildNpcDialogue(room, note, avatarWorld, room.levels);

    const npc: RoomNpc = {
      ...room.npc,
      name: avatar.name,
      role: avatar.role,
      description: avatar.description,
      narrationScript: formatCueAsLegacyScript(dialogue.roomIntro),
      avatarId: avatar.id,
      avatarImagePath: avatar.imagePath,
      avatarAltText: avatar.altText,
      dialogue,
    };
    const levels = room.levels.map((level, levelIndex) =>
      levelIndex === 0
        ? {
            ...level,
            entryCondition: `Start the room with guidance from ${avatar.name}, the selected ${avatar.subject} NPC avatar.`,
          }
        : level,
    );

    return {
      ...room,
      npc,
      levels,
      roomMap: {
        ...room.roomMap,
        layout: {
          ...room.roomMap.layout,
          entryArea: `${avatar.name} greets the player at the entrance beside the first lock. Place the first clue object in clear view so the player immediately knows the room is based on ${room.topic}.`,
        },
        elements: room.roomMap.elements.map((element) =>
          element.type === "npc-guide"
            ? {
                ...element,
                name: avatar.name,
                description: `${avatar.name} serves as the ${avatar.role}, explaining how ${room.topic} clues connect each lock, reward, and exit path.`,
                gameplayPurpose: `Guides the player through the linear ${room.topic} progression and offers in-world hints without solving the puzzles.`,
              }
            : element,
        ),
      },
    };
  });
}

function buildAvatarRoomWorld(room: GeneratedRoom, avatar: NpcAvatar): RoomWorld {
  return {
    theme: room.theme,
    setting: room.theme,
    conflict: room.storyIntro,
    escapeMechanism: "final escape mechanism",
    visualMotifs: [],
    npcName: avatar.name,
    npcRole: avatar.role,
    npcDescription: avatar.description,
    npcAvatarId: avatar.id,
    npcAvatarImagePath: avatar.imagePath,
    npcAvatarAltText: avatar.altText,
  };
}

function validateNpcAvatarAssignments(rooms: GeneratedRoom[], notes: NotesBankItem[]): GeneratedRoom[] {
  for (const [index, room] of rooms.entries()) {
    const note = notes[index % notes.length];
    const allowedAvatars = getNpcAvatarsForSubject(note.subject || room.subject);

    if (allowedAvatars.length === 0) {
      throw new Error(`No generated NPC avatars are available for subject ${note.subject}. Add assets under the subject NPC avatar folder before generating this room.`);
    }

    const selectedAvatar = allowedAvatars.find((avatar) => avatar.id === room.npc.avatarId);
    if (!selectedAvatar) {
      throw new Error(`Room ${room.roomId} must use an NPC avatar configured for ${note.subject}.`);
    }

    if (
      room.npc.name !== selectedAvatar.name ||
      room.npc.role !== selectedAvatar.role ||
      room.npc.description !== selectedAvatar.description ||
      room.npc.avatarImagePath !== selectedAvatar.imagePath ||
      room.npc.avatarAltText !== selectedAvatar.altText
    ) {
      throw new Error(`Room ${room.roomId} NPC must match the selected ${note.subject} avatar metadata.`);
    }

    const cueSpeakerNames = [
      room.npc.dialogue.roomIntro.speakerName,
      room.npc.dialogue.roomComplete.speakerName,
      ...room.npc.dialogue.levels.flatMap((dialogue) => [
        dialogue.intro.speakerName,
        dialogue.hint.speakerName,
        dialogue.success.speakerName,
        dialogue.failure.speakerName,
      ]),
    ];

    if (cueSpeakerNames.some((speakerName) => speakerName !== selectedAvatar.name)) {
      throw new Error(`Room ${room.roomId} NPC dialogue must use only the selected avatar speaker name.`);
    }
  }

  return rooms;
}

function createMockRoomFromNote(
  note: NotesBankItem,
  index: number,
  sizingOptions: GenerationSizingOptions = {},
): GeneratedRoom {
  const keywords = extractKeywords(note);
  const world = resolveRoomWorld(note, index, keywords);
  const roomId = `room-${slugify(world.theme)}-${slugify(note.topic)}`;
  const imagePrompt = buildImagePrompt(note, world, keywords);
  const levelCount = estimateLevelCountFromNote(note, sizingOptions.maxLevelsPerRoom);
  const questionsPerLevel = estimateQuestionsPerLevelFromNote(note, sizingOptions.maxQuestionsPerLevel);
  const levelBlueprints = buildLevelBlueprints(note, world, levelCount);
  const levels = levelBlueprints.map((blueprint, levelIndex) =>
    createMockLevel(note, keywords, blueprint, levelIndex + 1, questionsPerLevel),
  );

  return enrichRoomWithGameplayMap(
    {
      roomId,
      subject: note.subject,
      chapter: note.chapter,
      topic: note.topic,
      theme: world.theme,
      storyIntro: buildStoryIntro(note, world),
      imagePrompt,
      narrationScript: buildRoomNarrationScript(note, world),
      narration: buildInitialRoomNarration(note, world),
      npc: buildRoomNpc(note, world),
      levels,
      roomMap: {
        overview: "",
        layout: {
          overview: "",
          entryArea: "",
          exitArea: "",
          visualStyle: "",
          traversalPath: [],
          zones: [],
          spatialRelationships: [],
          interactionModel: "",
        },
        elements: [],
        elementConnections: [],
        implementationNotes: [],
      },
      levelLinks: [],
      finalEscapeCondition: buildFinalEscapeCondition(note, world, levelCount),
    },
    note,
    world,
  );
}

function createMockLevel(
  note: NotesBankItem,
  keywords: string[],
  blueprint: LevelBlueprint,
  levelNumber: number,
  questionsPerLevel = QUESTIONS_PER_MOCK_LEVEL,
): Level {
  const questions = createMockQuestions(note, keywords, levelNumber, questionsPerLevel);

  return {
    levelNumber: toLevelNumber(levelNumber),
    objective: blueprint.objective,
    settingDescription: blueprint.settingDescription,
    layoutDescription: buildLevelLayoutDescription(note, blueprint, levelNumber),
    entryCondition: blueprint.entryCondition,
    exitCondition: blueprint.exitCondition,
    linkedElementIds: [],
    playerActions: buildLevelPlayerActions(note, blueprint, levelNumber),
    successCriteria: buildLevelSuccessCriteria(blueprint),
    failureState: `If the player answers too many ${note.topic} checks incorrectly, keep the level locked, replay the NPC hint, and let the player inspect the clue object again.`,
    developerNotes: buildLevelDeveloperNotes(note, levelNumber),
    questions,
    rewardItem: blueprint.rewardItem,
    xpReward: 100 + levelNumber * 25,
    unlocks: [...blueprint.unlocks],
  };
}

function createMockQuestions(
  note: NotesBankItem,
  keywords: string[],
  levelNumber: number,
  questionsPerLevel = QUESTIONS_PER_MOCK_LEVEL,
): Question[] {
  const learningPoints = buildLearningPoints(note, keywords);
  const questionDifficulty = resolveQuestionDifficulty(note.difficulty, levelNumber);

  return Array.from({ length: questionsPerLevel }, (_, questionIndex) => {
    const learningPointIndex = ((levelNumber - 1) * questionsPerLevel + questionIndex) % learningPoints.length;
    const learningPoint = learningPoints[learningPointIndex];
    const prompt = buildConceptQuestionPrompt(note, learningPoint, questionIndex);

    return {
      id: `${slugify(note.subject)}-${slugify(note.topic)}-l${levelNumber}-q${questionIndex + 1}`,
      prompt,
      acceptedAnswers: uniqueNonEmptyStrings([learningPoint.answer, ...learningPoint.alternateAnswers]),
      hint: `Focus on the concept ${learningPoint.concept}, not on note metadata or page labels.`,
      explanation: `${learningPoint.concept}: ${learningPoint.answer}`,
      sourceExcerpt: learningPoint.sourceExcerpt,
      learningObjective: `Apply the ${learningPoint.concept} concept when solving ${note.topic} problems.`,
      difficulty: questionDifficulty,
      relatedElementId: null,
      implementationNotes:
        "Attach this to the level puzzle lock as a standalone concept question. The player-facing prompt must not ask about authors, pages, chapters, excerpts, or note formatting.",
      xpReward: 25 + levelNumber * 5 + questionIndex * 5,
    };
  });
}

function buildLearningPoints(note: NotesBankItem, keywords: string[]): LearningPoint[] {
  const sentences = extractSentences(note.content);
  const points = sentences
    .map((sentence) => buildLearningPointFromSentence(sentence, note, keywords))
    .filter((point): point is LearningPoint => point !== null);
  const uniquePoints = dedupeLearningPoints(points);

  if (uniquePoints.length > 0) {
    return uniquePoints;
  }

  const fallbackConcepts = keywords.length > 0 ? keywords : [note.topic];
  return fallbackConcepts.map((concept) => ({
    concept,
    answer: concept,
    alternateAnswers: [note.topic],
    sourceExcerpt: cleanSourceExcerpt(note.content || note.topic),
  }));
}

function buildLearningPointFromSentence(
  sentence: string,
  note: NotesBankItem,
  keywords: string[],
): LearningPoint | null {
  const sourceExcerpt = cleanSourceExcerpt(sentence);
  if (!isLearningSentence(sourceExcerpt)) {
    return null;
  }

  const concept = extractConceptLabel(sourceExcerpt, note, keywords);
  const answer = extractConceptAnswer(sourceExcerpt, concept);
  const alternateAnswers = [
    concept,
    ...extractKeywordsFromText(`${concept} ${answer}`).filter((keyword) => keyword !== concept.toLowerCase()).slice(0, 4),
  ];

  return {
    concept,
    answer,
    alternateAnswers,
    sourceExcerpt,
  };
}

function buildConceptQuestionPrompt(
  note: NotesBankItem,
  learningPoint: LearningPoint,
  questionIndex: number,
): string {
  const concept = learningPoint.concept.toLowerCase();

  if (concept === "physical quantity") {
    return "What two parts make up any physical quantity?";
  }

  if (concept === "base units") {
    return "What are base units used for in Physics?";
  }

  if (concept === "derived units") {
    return "How are derived units related to base units?";
  }

  if (concept === "dimensional consistency") {
    return "What must be true for an equation to be dimensionally consistent?";
  }

  if (concept === "measurement uncertainty") {
    return "How is measurement uncertainty determined from an instrument?";
  }

  if (concept === "newton") {
    return "What are the SI base units of a newton?";
  }

  if (concept === "unit notation") {
    return "Why should separate units be written with clear spacing?";
  }

  if (concept === "instrument uncertainty") {
    return "How do you decide the uncertainty of a digital or scale instrument?";
  }

  if (concept === "length measurement uncertainty") {
    return "What uncertainty should be used for length measurements that require two readings?";
  }

  if (concept === "uncertainty calculation") {
    return "When combining measured quantities, how should uncertainty be calculated?";
  }

  if (concept === "systematic error" || concept === "systemic error") {
    return "What is a systematic error in measurement?";
  }

  if (concept === "random error") {
    return "What is a random error in measurement?";
  }

  if (concept === "accuracy") {
    return "What does accuracy describe in a measurement?";
  }

  if (concept === "precision") {
    return "What does precision describe in repeated measurements?";
  }

  if (isFormulaLike(learningPoint.answer)) {
    return `How is ${learningPoint.concept} represented or calculated in ${note.topic}?`;
  }

  const prompts = [
    `What does ${learningPoint.concept} mean in ${note.topic}?`,
    `Which rule or relationship involving ${learningPoint.concept} should be applied in ${note.topic}?`,
    `Why is ${learningPoint.concept} important when solving ${note.topic} problems?`,
    `What condition or result is associated with ${learningPoint.concept}?`,
    `How would a student use ${learningPoint.concept} to progress through this physics puzzle?`,
    `Which concept explains the behavior of ${learningPoint.concept} in this room?`,
    `What should the player know about ${learningPoint.concept} before unlocking the next mechanism?`,
  ];

  return prompts[questionIndex % prompts.length];
}

function dedupeLearningPoints(points: LearningPoint[]): LearningPoint[] {
  const seen = new Set<string>();
  const uniquePoints: LearningPoint[] = [];

  for (const point of points) {
    const key = `${point.concept.toLowerCase()}|${point.answer.toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    uniquePoints.push(point);
  }

  return uniquePoints;
}

function extractConceptLabel(sentence: string, note: NotesBankItem, keywords: string[]): string {
  const sentenceLower = sentence.toLowerCase();

  if (sentenceLower.includes("unit of force") && sentenceLower.includes("newton")) {
    return "newton";
  }

  if (sentenceLower.includes("spacing between different units")) {
    return "unit notation";
  }

  if (sentenceLower.includes("must have the same units") || sentenceLower.includes("dimensionally consistent")) {
    return "dimensional consistency";
  }

  if (sentenceLower.includes("smallest division") && sentenceLower.includes("digital")) {
    return "instrument uncertainty";
  }

  if (sentenceLower.includes("length measurements") || sentenceLower.includes("need 2 measurements")) {
    return "length measurement uncertainty";
  }

  if (sentenceLower.includes("calculation of uncertainties") || sentenceLower.includes("uncertainties of derived quantities")) {
    return "uncertainty calculation";
  }

  const colonMatch = sentence.match(/^(.{3,90}?)\s*:\s*(.+)$/);
  if (colonMatch) {
    return cleanConceptLabel(colonMatch[1], note, keywords);
  }

  const definitionMatch = sentence.match(/^(.{3,90}?)\s+(?:is|are|states that|describes|refers to)\b/i);
  if (definitionMatch) {
    return cleanConceptLabel(definitionMatch[1], note, keywords);
  }

  const formulaMatch = sentence.match(/^(.{2,60}?)\s*=\s*[^=]+$/);
  if (formulaMatch) {
    return cleanConceptLabel(formulaMatch[1], note, keywords);
  }

  const keyword = keywords.find((candidate) => sentenceLower.includes(candidate.toLowerCase()));
  return cleanConceptLabel(keyword || note.topic, note, keywords);
}

function extractConceptAnswer(sentence: string, concept: string): string {
  const sentenceLower = sentence.toLowerCase();
  const conceptLower = concept.toLowerCase();

  if (conceptLower === "physical quantity" || sentenceLower.includes("physical quantity has 2 parts")) {
    return "a numerical magnitude and a unit";
  }

  if (conceptLower === "base units") {
    return "base units are fundamental SI units used to express derived units";
  }

  if (conceptLower === "derived units") {
    return "derived units can be expressed in terms of base units";
  }

  if (conceptLower === "dimensional consistency") {
    return "terms that are added, subtracted, compared, or equated must have the same units";
  }

  if (conceptLower === "measurement uncertainty") {
    return "uncertainty is determined by the precision or smallest division of the measuring instrument";
  }

  if (conceptLower === "newton") {
    return "N = kg m s^-2";
  }

  if (conceptLower === "unit notation") {
    return "spacing prevents confusion between units such as metres per second and per millisecond";
  }

  if (conceptLower === "instrument uncertainty") {
    return "use the smallest division for a digital instrument, or half the smallest division for a physical scale";
  }

  if (conceptLower === "length measurement uncertainty") {
    return "use the smallest division because a length usually comes from two position readings";
  }

  if (conceptLower === "uncertainty calculation") {
    return "add absolute uncertainties for addition or subtraction, and add fractional uncertainties for products and powers";
  }

  const formulaMatch = sentence.match(/^(.{2,60}?)\s*=\s*([^=]+)$/);
  if (formulaMatch) {
    return truncateForPrompt(`${cleanConceptLabel(formulaMatch[1], { topic: concept } as NotesBankItem, [])} = ${formulaMatch[2].trim()}`, 180);
  }

  const colonMatch = sentence.match(/^.{3,90}?\s*:\s*(.+)$/);
  if (colonMatch) {
    return truncateForPrompt(colonMatch[1].trim(), 180);
  }

  const definitionMatch = sentence.match(/^.{3,90}?\s+(?:is|are|states that|describes|refers to)\s+(.+)$/i);
  if (definitionMatch) {
    return truncateForPrompt(definitionMatch[1].trim(), 180);
  }

  return truncateForPrompt(sentence, 180);
}

function cleanConceptLabel(rawLabel: string, note: NotesBankItem, keywords: string[]): string {
  const label = rawLabel
    .replace(/^[\s•–-]+/g, "")
    .replace(/^[\s•–-]*\d+(?:\.\d+)*\s*/g, "")
    .replace(/^[A-Z][A-Za-z\s]+?\s+\d+(?:\.\d+)*\s+[A-Z][A-Za-z\s]+?\s+/g, "")
    .replace(/^in\s+[A-Za-z]+,\s*/i, "")
    .replace(/^(the|a|an)\s+/i, "")
    .replace(/\s+(?:is|are)\s+(?:defined|given)\s+by$/i, "")
    .replace(/\s*\([^)]*$/g, "")
    .replace(/[():;,.\s]+$/g, "")
    .trim();
  const lowerLabel = label.toLowerCase();

  if (lowerLabel.includes("physical quantity has")) {
    return "physical quantity";
  }

  if (lowerLabel.includes("following units are base units")) {
    return "base units";
  }

  if (lowerLabel.startsWith("such units")) {
    return "derived units";
  }

  if (lowerLabel.includes("equation must be homogeneous") || lowerLabel.includes("dimensionally consistent")) {
    return "dimensional consistency";
  }

  if (lowerLabel.includes("no measurement")) {
    return "measurement uncertainty";
  }

  if (lowerLabel.includes("systemic error") || lowerLabel.includes("systematic error")) {
    return "systematic error";
  }

  if (lowerLabel.includes("random error")) {
    return "random error";
  }

  if (lowerLabel.includes("accuracy")) {
    return "accuracy";
  }

  if (lowerLabel.includes("precision")) {
    return "precision";
  }

  if (lowerLabel.includes("responsiveness")) {
    return "responsiveness";
  }

  if (lowerLabel.includes("sensitivity")) {
    return "sensitivity";
  }

  if (lowerLabel.includes("reliability")) {
    return "reliability";
  }

  if (lowerLabel.includes("reproducibility")) {
    return "reproducibility";
  }

  if (lowerLabel.includes("quantity should be expressed")) {
    return "uncertainty reporting";
  }

  if (lowerLabel.includes("constant acceleration")) {
    return "constant acceleration equations";
  }

  if (
    !label ||
    label.length < 3 ||
    label.length > 48 ||
    /^(there|this|that|these|those|for example|note|if|since|when|while|where|do|as|for)\b/i.test(label) ||
    NON_LEARNING_SENTENCE_PATTERNS.some((pattern) => pattern.test(label))
  ) {
    return pickConceptKeywordFromText(rawLabel, note, keywords);
  }

  return truncateForPrompt(label, 70);
}

function pickConceptKeywordFromText(text: string, note: NotesBankItem, keywords: string[]): string {
  const textLower = text.toLowerCase();
  const keyword = keywords.find((candidate) => {
    const candidateLower = candidate.toLowerCase();
    return candidateLower.length > 3 && textLower.includes(candidateLower);
  });

  return keyword || keywords[0] || note.topic;
}

function isFormulaLike(value: string): boolean {
  return /=|∝|∆|\\frac|sqrt|sin|cos|tan|kg|m s|N m|J|W/.test(value);
}

function uniqueNonEmptyStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function normalizeQuestionDetails(
  note: NotesBankItem,
  question: Question,
  levelNumber: number,
  questionIndex: number,
): Question {
  const sentences = extractSentences(note.content);
  const safeSentences = sentences.length > 0 ? sentences : [note.topic];
  const sourceExcerpt = question.sourceExcerpt || safeSentences[(levelNumber + questionIndex) % safeSentences.length] || note.topic;

  return {
    ...question,
    sourceExcerpt,
    learningObjective:
      question.learningObjective ||
      `Use ${note.topic} knowledge from ${note.chapter} to solve Level ${levelNumber}, Question ${questionIndex + 1}.`,
    difficulty: question.difficulty || resolveQuestionDifficulty(note.difficulty, levelNumber),
    relatedElementId: question.relatedElementId ?? null,
    implementationNotes:
      question.implementationNotes ||
      "Attach this question to the level puzzle lock and reveal the hint only after the player asks for help or submits an incorrect answer.",
  };
}

function applyWorldToRoom(
  room: GeneratedRoom,
  note: NotesBankItem,
  index: number,
  sizingOptions: GenerationSizingOptions = {},
): GeneratedRoom {
  const keywords = extractKeywords(note);
  const world = resolveRoomWorld(note, index, keywords);
  const levelCount = estimateLevelCountFromNote(note, sizingOptions.maxLevelsPerRoom);
  const questionsPerLevel = estimateQuestionsPerLevelFromNote(note, sizingOptions.maxQuestionsPerLevel);
  const levels = normalizeLevelsForRoom(room.levels, note, world, keywords, levelCount, questionsPerLevel);

  return enrichRoomWithGameplayMap(
    {
      ...room,
      theme: world.theme,
      storyIntro: buildStoryIntro(note, world),
      imagePrompt: buildImagePrompt(note, world, keywords),
      narrationScript: buildRoomNarrationScript(note, world),
      narration: buildInitialRoomNarration(note, world),
      npc: buildRoomNpc(note, world),
      levels,
      finalEscapeCondition: buildFinalEscapeCondition(note, world, levelCount),
    },
    note,
    world,
  );
}

function buildLevelBlueprints(
  note: NotesBankItem,
  world: RoomWorld,
  levelCount: number,
): LevelBlueprint[] {
  return Array.from({ length: levelCount }, (_, index) => {
    const levelNumber = index + 1;
    const motif = world.visualMotifs[index % world.visualMotifs.length];
    const nextUnlock = levelNumber < levelCount ? `Level ${levelNumber + 1} Gate` : "Room Exit";

    if (levelNumber === 1) {
      return {
        objective: `Enter the ${world.theme} and decode the first ${note.topic} clue path.`,
        settingDescription: `The opening zone surrounds players with ${motif} and introduces ${note.topic} as the rule that controls the ${world.theme}.`,
        entryCondition: `Start the room with guidance from ${world.npcName}.`,
        exitCondition: `Solve the first ${note.topic} puzzle lock and claim the Entry Clue Shard.`,
        rewardItem: "Entry Clue Shard",
        unlocks: [nextUnlock],
      };
    }

    if (levelNumber === levelCount) {
      return {
        objective: `Defeat the final ${note.topic} knowledge lock and activate the ${world.escapeMechanism}.`,
        settingDescription: `The final chamber gathers the room's clues around ${motif}, turning ${note.topic} into the last escape sequence.`,
        entryCondition: `Enter after collecting the Level ${levelNumber - 1} reward item.`,
        exitCondition: `Answer the final ${note.topic} challenge set and activate the ${world.escapeMechanism}.`,
        rewardItem: `${world.escapeMechanism} Core`,
        unlocks: [nextUnlock],
      };
    }

    return {
      objective: `Use ${note.topic} clues to unlock chamber ${levelNumber} of the ${world.theme}.`,
      settingDescription: `This chamber uses ${motif} to connect the previous clue chain to a deeper ${note.topic} puzzle.`,
      entryCondition: `Enter after collecting the Level ${levelNumber - 1} reward item.`,
      exitCondition: `Complete the chamber ${levelNumber} questions and claim the next progression item.`,
      rewardItem: `Level ${levelNumber} Decoder`,
      unlocks: [nextUnlock],
    };
  });
}

function buildLevelLayoutDescription(
  note: NotesBankItem,
  blueprint: LevelBlueprint,
  levelNumber: number,
): string {
  return [
    `Level ${levelNumber} is a self-contained chamber in the route for ${note.topic}.`,
    `The player should enter through a locked threshold, inspect one central clue prop, solve a puzzle lock using the question set, then collect ${blueprint.rewardItem}.`,
    `The level ends only when this reward item is granted and the next gate or exit becomes visibly available.`,
  ].join(" ");
}

function buildLevelPlayerActions(
  note: NotesBankItem,
  blueprint: LevelBlueprint,
  levelNumber: number,
): string[] {
  return [
    `Enter Level ${levelNumber} after satisfying: ${blueprint.entryCondition}`,
    `Inspect the level clue object and read the ${note.topic} source excerpt attached to it.`,
    "Answer every question on the puzzle lock, using hints when needed.",
    `Collect ${blueprint.rewardItem} after the puzzle lock accepts the answers.`,
    `Use ${blueprint.rewardItem} to trigger: ${blueprint.exitCondition}`,
  ];
}

function buildLevelSuccessCriteria(blueprint: LevelBlueprint): string[] {
  return [
    "All required questions in the level are answered correctly.",
    `${blueprint.rewardItem} is added to the player's inventory or progression state.`,
    `The level exit condition is met: ${blueprint.exitCondition}`,
    `The next unlock target becomes available: ${blueprint.unlocks.join(", ")}.`,
  ];
}

function buildLevelDeveloperNotes(note: NotesBankItem, levelNumber: number): string[] {
  return [
    `Use the selected note content as the source of truth for Level ${levelNumber}; do not add concepts that are absent from the note unless they are only visual flavor.`,
    "Keep the clue object, puzzle lock, and reward item visible together so players understand the cause-and-effect chain.",
    `Show the ${note.topic} source excerpt near the puzzle UI to make the game feel grounded in the input material.`,
  ];
}

function normalizeLevelsForRoom(
  levels: Level[],
  note: NotesBankItem,
  world: RoomWorld,
  keywords: string[],
  levelCount: number,
  questionsPerLevel = QUESTIONS_PER_MOCK_LEVEL,
): Level[] {
  const blueprints = buildLevelBlueprints(note, world, levelCount);

  return blueprints.map((blueprint, index) => {
    const levelNumber = index + 1;
    const existingLevel = levels[index];

    if (!existingLevel) {
      return createMockLevel(note, keywords, blueprint, levelNumber, questionsPerLevel);
    }

    const generatedQuestions = createMockQuestions(note, keywords, levelNumber, questionsPerLevel);
    const questions =
      Array.isArray(existingLevel.questions) && existingLevel.questions.length >= MIN_QUESTIONS_PER_LEVEL
        ? existingLevel.questions.slice(0, questionsPerLevel)
        : generatedQuestions;
    const normalizedQuestions = questions.map((question, questionIndex) =>
      normalizeQuestionDetails(note, question, levelNumber, questionIndex),
    );

    return {
      ...existingLevel,
      levelNumber: toLevelNumber(levelNumber),
      objective: existingLevel.objective || blueprint.objective,
      settingDescription: blueprint.settingDescription,
      layoutDescription: buildLevelLayoutDescription(note, blueprint, levelNumber),
      entryCondition: blueprint.entryCondition,
      exitCondition: blueprint.exitCondition,
      linkedElementIds: [],
      playerActions: buildLevelPlayerActions(note, blueprint, levelNumber),
      successCriteria: buildLevelSuccessCriteria(blueprint),
      failureState: `If the player answers too many ${note.topic} checks incorrectly, keep the level locked, replay the NPC hint, and let the player inspect the clue object again.`,
      developerNotes: buildLevelDeveloperNotes(note, levelNumber),
      questions: normalizedQuestions,
      rewardItem: existingLevel.rewardItem || blueprint.rewardItem,
      xpReward: typeof existingLevel.xpReward === "number" ? existingLevel.xpReward : 100 + levelNumber * 25,
      unlocks:
        Array.isArray(existingLevel.unlocks) && existingLevel.unlocks.length > 0
          ? [...existingLevel.unlocks]
          : [...blueprint.unlocks],
    };
  });
}

function enrichRoomWithGameplayMap(
  room: GeneratedRoom,
  note: NotesBankItem,
  world: RoomWorld,
): GeneratedRoom {
  const elements: RoomElement[] = [
    {
      id: `${room.roomId}-npc-guide`,
      name: room.npc.name,
      type: "npc-guide",
      scope: "room",
      levelNumber: null,
      description: `${room.npc.name} moves through the ${world.theme}, explaining how ${note.topic} clues connect each lock, reward, and exit path.`,
      gameplayPurpose: `Guides the player through the linear ${note.topic} progression and offers in-world hints without solving the puzzles.`,
      relatedQuestionIds: [],
    },
  ];
  const elementConnections: ElementConnection[] = [];
  const levelLinks: LevelLink[] = [];

  const levels = room.levels.map((level, index) => {
    const levelNumber = toLevelNumber(index + 1);
    const nextLevelNumber = index < room.levels.length - 1 ? toLevelNumber(index + 2) : null;
    const motif = world.visualMotifs[index % world.visualMotifs.length];
    const entryId = `${room.roomId}-l${levelNumber}-entry-lock`;
    const clueId = `${room.roomId}-l${levelNumber}-clue-object`;
    const puzzleId = `${room.roomId}-l${levelNumber}-puzzle-lock`;
    const rewardId = `${room.roomId}-l${levelNumber}-reward-item`;
    const linkedElementIds = [entryId, clueId, puzzleId, rewardId];
    const questions = level.questions.map((question) => ({
      ...question,
      relatedElementId: puzzleId,
      implementationNotes: `${question.implementationNotes} This question should be surfaced by ${puzzleId}.`,
    }));
    const questionIds = questions.map((question) => question.id);

    elements.push(
      {
        id: entryId,
        name: `Level ${levelNumber} Entry Lock`,
        type: "entry-lock",
        scope: "level",
        levelNumber,
        description: `A themed threshold built from ${motif}. It checks whether the player has met the entry condition for Level ${levelNumber}: ${level.entryCondition}`,
        gameplayPurpose: `Starts Level ${levelNumber} and frames the next ${note.topic} objective.`,
        relatedQuestionIds: [],
      },
      {
        id: clueId,
        name: `Level ${levelNumber} Clue Object`,
        type: "clue-object",
        scope: "level",
        levelNumber,
        description: `An interactable ${motif} clue that turns the note content into a visible hint trail for ${level.objective}`,
        gameplayPurpose: `Reveals what concept the Level ${levelNumber} puzzle lock is testing.`,
        relatedQuestionIds: [],
      },
      {
        id: puzzleId,
        name: `Level ${levelNumber} Puzzle Lock`,
        type: "puzzle-lock",
        scope: "level",
        levelNumber,
        description: `The main Level ${levelNumber} knowledge lock. It uses the linked questions to test ${note.topic} before releasing the reward item.`,
        gameplayPurpose: `Requires the player to answer the Level ${levelNumber} question set before progression continues.`,
        relatedQuestionIds: questionIds,
      },
      {
        id: rewardId,
        name: level.rewardItem,
        type: "reward-item",
        scope: "level",
        levelNumber,
        description: `A progression item earned after clearing the Level ${levelNumber} puzzle lock. It carries the solved ${note.topic} clue into the next connection.`,
        gameplayPurpose: nextLevelNumber
          ? `Unlocks Level ${nextLevelNumber}.`
          : `Powers the final ${world.escapeMechanism}.`,
        relatedQuestionIds: [],
      },
    );

    elementConnections.push(
      {
        fromElementId: `${room.roomId}-npc-guide`,
        toElementId: entryId,
        relationship: "guides",
        description: `${room.npc.name} points the player toward the Level ${levelNumber} entry lock and explains the entry condition.`,
      },
      {
        fromElementId: entryId,
        toElementId: clueId,
        relationship: "reveals",
        description: `Opening the Level ${levelNumber} entry lock reveals the clue object tied to ${note.topic}.`,
      },
      {
        fromElementId: clueId,
        toElementId: puzzleId,
        relationship: "guides",
        description: `The Level ${levelNumber} clue object explains what the puzzle lock is asking the player to solve.`,
      },
      {
        fromElementId: puzzleId,
        toElementId: rewardId,
        relationship: "rewards",
        description: `Solving the Level ${levelNumber} puzzle lock grants ${level.rewardItem}.`,
      },
    );

    if (nextLevelNumber) {
      const nextEntryId = `${room.roomId}-l${nextLevelNumber}-entry-lock`;

      elementConnections.push({
        fromElementId: rewardId,
        toElementId: nextEntryId,
        relationship: "unlocks",
        description: `${level.rewardItem} opens the path from Level ${levelNumber} to Level ${nextLevelNumber}.`,
      });

      levelLinks.push({
        fromLevelNumber: levelNumber,
        toLevelNumber: nextLevelNumber,
        requiredElementId: rewardId,
        unlockCondition: `Claim ${level.rewardItem} by completing Level ${levelNumber}.`,
        transitionDescription: `${level.rewardItem} carries the solved ${note.topic} clue into Level ${nextLevelNumber}, where the next chamber builds on it.`,
      });
    } else {
      const exitId = `${room.roomId}-final-exit-gate`;
      linkedElementIds.push(exitId);

      elements.push({
        id: exitId,
        name: `${world.escapeMechanism} Exit Gate`,
        type: "exit-gate",
        scope: "level",
        levelNumber,
        description: `The final escape gate for the ${world.theme}. It activates only after the player earns ${level.rewardItem}.`,
        gameplayPurpose: `Completes the room by triggering the ${world.escapeMechanism}.`,
        relatedQuestionIds: [],
      });

      elementConnections.push({
        fromElementId: rewardId,
        toElementId: exitId,
        relationship: "unlocks",
        description: `${level.rewardItem} activates the ${world.escapeMechanism} and opens the room exit.`,
      });
    }

    return {
      ...level,
      levelNumber,
      linkedElementIds,
      questions,
    };
  });

  const layout = buildRoomLayout(room, note, world, levels);
  const narration = buildRoomNarration(room, note, world, levels);
  const npcDialogue = buildNpcDialogue(room, note, world, levels);
  const npc = {
    ...room.npc,
    narrationScript: formatCueAsLegacyScript(npcDialogue.roomIntro),
    dialogue: npcDialogue,
  };

  return {
    ...room,
    narrationScript: formatCueAsLegacyScript(narration.roomIntro),
    narration,
    npc,
    levels,
    roomMap: {
      overview: `The ${world.theme} is a linear ${levels.length}-level escape room for ${note.topic}. Each level has an entry lock, clue object, puzzle lock, and reward item; each reward unlocks the next level until the ${world.escapeMechanism} opens the final exit.`,
      layout,
      elements,
      elementConnections,
      implementationNotes: [
        `Build this as a linear room with ${levels.length} playable zones plus a final exit interaction.`,
        "Use roomMap.elements as the authoritative list of interactable objects; use elementConnections for dependency edges and unlock animations.",
        "Use levels[].linkedElementIds to decide which props appear in each level zone.",
        "Use questions[].sourceExcerpt so the puzzle UI stays visibly grounded in the selected note content.",
      ],
    },
    levelLinks,
  };
}

function buildRoomLayout(
  room: GeneratedRoom,
  note: NotesBankItem,
  world: RoomWorld,
  levels: Level[],
): RoomLayout {
  const zones: RoomZone[] = levels.map((level, index) => {
    const levelNumber = level.levelNumber;
    const motif = world.visualMotifs[index % world.visualMotifs.length];

    return {
      id: `${room.roomId}-zone-l${levelNumber}`,
      name: `Level ${levelNumber} ${motif} Zone`,
      levelNumber,
      purpose: level.objective,
      visualDescription: `${level.settingDescription} The zone should visibly contain the linked props: ${level.linkedElementIds.join(", ")}.`,
      placement:
        levelNumber === 1
          ? "front of the room, directly after the entry camera/player spawn"
          : levelNumber === levels.length
            ? "back of the room, immediately before the final exit gate"
            : `middle route position ${levelNumber - 1}, between Level ${levelNumber - 1} and Level ${levelNumber + 1}`,
      interactableElementIds: [...level.linkedElementIds],
    };
  });
  const spatialRelationships: SpatialRelationship[] = zones.slice(0, -1).map((zone, index) => {
    const nextZone = zones[index + 1];
    const requiredUnlockElementId = levels[index].linkedElementIds.find((id) => id.endsWith("-reward-item")) ?? null;

    return {
      fromZoneId: zone.id,
      toZoneId: nextZone.id,
      relationship: "leads-to",
      requiredUnlockElementId,
      description: `${zone.name} leads to ${nextZone.name} only after the player earns ${levels[index].rewardItem}.`,
    };
  });

  return {
    overview: `Lay out ${room.theme} as a single linear escape room for ${note.topic}; the player should always understand that each solved level physically opens the next zone.`,
    entryArea: `${world.npcName} greets the player at the entrance beside the first lock. Place the first clue object in clear view so the player immediately knows the room is based on ${note.topic}.`,
    exitArea: `The final zone ends at the ${world.escapeMechanism} gate. It should stay visibly powered down until the final reward item is collected.`,
    visualStyle: `Use ${world.visualMotifs.join(", ")} as recurring motifs. Each motif should appear as both environmental dressing and a functional clue, not only background decoration.`,
    traversalPath: zones.map((zone) => zone.id),
    zones,
    spatialRelationships,
    interactionModel: "Player inspects a clue object, answers all questions on the linked puzzle lock, receives a reward item, then uses that reward to unlock the next zone or final exit.",
  };
}

function buildRoomNarration(
  room: GeneratedRoom,
  note: NotesBankItem,
  world: RoomWorld,
  levels: Level[],
): RoomNarration {
  const finalLevel = levels[levels.length - 1];
  const finalExitId = finalLevel ? `${room.roomId}-final-exit-gate` : null;

  return {
    roomIntro: createNarrationCue({
      id: `${room.roomId}-narrator-room-intro`,
      speaker: "narrator",
      speakerName: "Narrator",
      trigger: "room-intro",
      levelNumber: null,
      relatedElementId: `${room.roomId}-npc-guide`,
      text: `Welcome to ${world.theme}. ${note.topic} has become an escape room, and each solved concept powers the next lock. Follow the clues, collect each reward, and activate the ${world.escapeMechanism}.`,
      voiceDirection: "Cinematic, energetic, clear pacing, student-friendly adventure tone.",
      implementationNotes: "Play when the room loads, before the player can interact with the first entry lock.",
    }),
    roomComplete: createNarrationCue({
      id: `${room.roomId}-narrator-room-complete`,
      speaker: "narrator",
      speakerName: "Narrator",
      trigger: "room-complete",
      levelNumber: finalLevel?.levelNumber ?? null,
      relatedElementId: finalExitId,
      text: `The ${world.escapeMechanism} activates. You have cleared the ${world.theme} by applying ${note.topic} and carrying every solved clue to the exit.`,
      voiceDirection: "Triumphant, warm, concise celebration with a sense of escape-room payoff.",
      implementationNotes: "Play after the final exit gate unlocks and before moving to the next room.",
    }),
    levelTransitions: levels.slice(0, -1).map((level) => {
      const nextLevelNumber = toLevelNumber(level.levelNumber + 1);

      return createNarrationCue({
        id: `${room.roomId}-narrator-transition-l${level.levelNumber}-to-l${nextLevelNumber}`,
        speaker: "narrator",
        speakerName: "Narrator",
        trigger: "level-transition",
        levelNumber: level.levelNumber,
        relatedElementId: `${room.roomId}-l${level.levelNumber}-reward-item`,
        text: `${level.rewardItem} locks into place. Level ${nextLevelNumber} opens, carrying the solved ${note.topic} idea into the next chamber.`,
        voiceDirection: "Forward-moving, suspenseful transition cue with crisp delivery.",
        implementationNotes: `Play immediately after ${level.rewardItem} unlocks Level ${nextLevelNumber}.`,
      });
    }),
    implementationNotes: [
      "Send cue.text to ElevenLabs as the script body and cue.voiceDirection as direction metadata or prompt context.",
      "Do not generate audio in this module; downstream game code should decide when to call ElevenLabs.",
      "Use cue.trigger and cue.relatedElementId to bind narration playback to room events.",
    ],
  };
}

function buildNpcDialogue(
  room: GeneratedRoom,
  note: NotesBankItem,
  world: RoomWorld,
  levels: Level[],
): RoomNpc["dialogue"] {
  const finalLevel = levels[levels.length - 1];

  return {
    roomIntro: createNarrationCue({
      id: `${room.roomId}-npc-room-intro`,
      speaker: "npc",
      speakerName: world.npcName,
      trigger: "room-intro",
      levelNumber: null,
      relatedElementId: `${room.roomId}-npc-guide`,
      text: `I am ${world.npcName}, your ${world.npcRole}. In this room, ${note.topic} controls the locks. I will guide you, but the concepts are yours to solve.`,
      voiceDirection: `In-character as ${world.npcName}; helpful, alert, encouraging, clear classroom-adventure delivery.`,
      implementationNotes: "Play when the player meets or activates the NPC guide at room start.",
    }),
    levels: levels.map((level) => buildNpcLevelDialogue(room, note, world, level)),
    roomComplete: createNarrationCue({
      id: `${room.roomId}-npc-room-complete`,
      speaker: "npc",
      speakerName: world.npcName,
      trigger: "room-complete",
      levelNumber: finalLevel?.levelNumber ?? null,
      relatedElementId: finalLevel ? `${room.roomId}-final-exit-gate` : `${room.roomId}-npc-guide`,
      text: `That is the full chain solved. The ${world.escapeMechanism} is active, and ${note.topic} has done exactly what it needed to do: open the way forward.`,
      voiceDirection: `Proud and relieved, still in character as ${world.npcName}; medium pace with a satisfying final beat.`,
      implementationNotes: "Play when the final escape condition is met.",
    }),
  };
}

function buildNpcLevelDialogue(
  room: GeneratedRoom,
  note: NotesBankItem,
  world: RoomWorld,
  level: Level,
): RoomNpc["dialogue"]["levels"][number] {
  const levelNumber = level.levelNumber;
  const entryId = `${room.roomId}-l${levelNumber}-entry-lock`;
  const clueId = `${room.roomId}-l${levelNumber}-clue-object`;
  const puzzleId = `${room.roomId}-l${levelNumber}-puzzle-lock`;
  const rewardId = `${room.roomId}-l${levelNumber}-reward-item`;

  return {
    levelNumber,
    intro: createNarrationCue({
      id: `${room.roomId}-npc-l${levelNumber}-intro`,
      speaker: "npc",
      speakerName: world.npcName,
      trigger: "level-intro",
      levelNumber,
      relatedElementId: entryId,
      text: `Level ${levelNumber}: ${level.objective} Start by reading the room, then connect the visible clues to the concept before touching the lock.`,
      voiceDirection: `Helpful guide voice for ${world.npcName}; focused, confident, not too fast.`,
      implementationNotes: `Play when the player enters Level ${levelNumber} or activates ${entryId}.`,
    }),
    hint: createNarrationCue({
      id: `${room.roomId}-npc-l${levelNumber}-hint`,
      speaker: "npc",
      speakerName: world.npcName,
      trigger: "level-hint",
      levelNumber,
      relatedElementId: clueId,
      text: `Look at the clue object first. The lock is testing ${note.topic}, so answer with the concept, formula, or relationship that explains this level.`,
      voiceDirection: `Gentle hint delivery; reassuring, slightly slower, avoids giving away the answer.`,
      implementationNotes: `Play after a hint request or after an incorrect attempt in Level ${levelNumber}.`,
    }),
    success: createNarrationCue({
      id: `${room.roomId}-npc-l${levelNumber}-success`,
      speaker: "npc",
      speakerName: world.npcName,
      trigger: "level-success",
      levelNumber,
      relatedElementId: rewardId,
      text: `Good. ${level.rewardItem} is yours. That answer did not just clear a question; it powered the next part of the escape route.`,
      voiceDirection: `Encouraging and upbeat; quick celebratory lift while staying in character.`,
      implementationNotes: `Play when all Level ${levelNumber} questions are answered and ${rewardId} appears.`,
    }),
    failure: createNarrationCue({
      id: `${room.roomId}-npc-l${levelNumber}-failure`,
      speaker: "npc",
      speakerName: world.npcName,
      trigger: "level-failure",
      levelNumber,
      relatedElementId: puzzleId,
      text: `Not quite. The mechanism is waiting for the physics idea, not a guess. Recheck the clue, then try the lock again.`,
      voiceDirection: `Calm, patient correction; no harshness, clear retry energy.`,
      implementationNotes: `Play when the player submits an incorrect answer or fails the Level ${levelNumber} lock.`,
    }),
  };
}

function buildImagePrompt(
  note: NotesBankItem,
  world: RoomWorld,
  keywords: string[],
): string {
  const clueTerms = keywords.slice(0, 5).join(", ") || note.topic;
  const motifs = world.visualMotifs.join(", ");

  return [
    `Create a polished educational escape-room key art image for a "${world.theme}" room.`,
    `Setting: ${world.setting}. Conflict: ${world.conflict}.`,
    `The room teaches ${note.subject}, chapter "${note.chapter}", topic "${note.topic}".`,
    `Include visual puzzle clues inspired by: ${clueTerms}, plus ${motifs}.`,
    "Style: bright cinematic classroom adventure, readable props, no text labels, no UI, safe for students.",
  ].join(" ");
}

function buildStoryIntro(note: NotesBankItem, world: RoomWorld): string {
  return [
    `Studying becomes a game: ${note.topic} has transformed into ${world.setting}.`,
    `${world.conflict}.`,
    `Use the notes from ${note.chapter} as power-ups, solve each lock, and claim the ${world.escapeMechanism}.`,
  ].join(" ");
}

function buildRoomNarrationScript(note: NotesBankItem, world: RoomWorld): string {
  return formatCueAsLegacyScript(buildInitialRoomNarration(note, world).roomIntro);
}

function buildRoomNpc(note: NotesBankItem, world: RoomWorld): RoomNpc {
  const roomIntro = createNarrationCue({
    id: `${slugify(world.theme)}-${slugify(note.topic)}-npc-room-intro`,
    speaker: "npc",
    speakerName: world.npcName,
    trigger: "room-intro",
    levelNumber: null,
    relatedElementId: null,
    text: `I am ${world.npcName}, your ${world.npcRole}. In this room, ${note.topic} is the key. I will guide you when the clues get tricky, but you still have to solve the locks yourself.`,
    voiceDirection: `In-character as ${world.npcName}; helpful, in-world, clear, encouraging.`,
    implementationNotes: "Initial NPC fallback line. Full per-level dialogue is attached after levels and room elements are generated.",
  });
  const roomComplete = createNarrationCue({
    id: `${slugify(world.theme)}-${slugify(note.topic)}-npc-room-complete`,
    speaker: "npc",
    speakerName: world.npcName,
    trigger: "room-complete",
    levelNumber: null,
    relatedElementId: null,
    text: `You solved the ${note.topic} chain and activated the ${world.escapeMechanism}. The route is open.`,
    voiceDirection: `Proud and relieved as ${world.npcName}; concise celebration.`,
    implementationNotes: "Fallback completion line used until full room enrichment attaches an element-linked cue.",
  });

  return {
    name: world.npcName,
    role: world.npcRole,
    description: world.npcDescription,
    narrationScript: formatCueAsLegacyScript(roomIntro),
    avatarId: world.npcAvatarId ?? "",
    avatarImagePath: world.npcAvatarImagePath ?? "",
    avatarAltText: world.npcAvatarAltText ?? "",
    dialogue: {
      roomIntro,
      levels: [],
      roomComplete,
    },
  };
}

function buildInitialRoomNarration(note: NotesBankItem, world: RoomWorld): RoomNarration {
  const roomIntro = createNarrationCue({
    id: `${slugify(world.theme)}-${slugify(note.topic)}-narrator-room-intro`,
    speaker: "narrator",
    speakerName: "Narrator",
    trigger: "room-intro",
    levelNumber: null,
    relatedElementId: null,
    text: `Welcome to ${world.theme}. ${note.topic} is no longer just a topic; it is the rulebook for this world. ${world.conflict}. Listen closely, collect each clue, and use what you learned from ${note.chapter} to reach the ${world.escapeMechanism}.`,
    voiceDirection: "Energetic game narrator; cinematic, playful, urgent, clear for students.",
    implementationNotes: "Initial narrator fallback line. Full structured narration is rebuilt after levels and room elements are generated.",
  });
  const roomComplete = createNarrationCue({
    id: `${slugify(world.theme)}-${slugify(note.topic)}-narrator-room-complete`,
    speaker: "narrator",
    speakerName: "Narrator",
    trigger: "room-complete",
    levelNumber: null,
    relatedElementId: null,
    text: `The ${world.escapeMechanism} activates, and the ${world.theme} opens because ${note.topic} has been solved.`,
    voiceDirection: "Triumphant narrator; warm, concise, celebratory.",
    implementationNotes: "Initial completion fallback line. Full room enrichment links this cue to the final exit element.",
  });

  return {
    roomIntro,
    roomComplete,
    levelTransitions: [],
    implementationNotes: [
      "Send narration cue text to ElevenLabs eleven_v3; this module does not generate audio files.",
    ],
  };
}

function createNarrationCue(cue: Omit<NarrationCue, "elevenLabsModel"> & { elevenLabsModel?: "eleven_v3" }): NarrationCue {
  return {
    ...cue,
    elevenLabsModel: ELEVENLABS_MODEL,
  };
}

function formatCueAsLegacyScript(cue: NarrationCue): string {
  return `[ElevenLabs ${cue.elevenLabsModel} | speaker: ${cue.speakerName} | trigger: ${cue.trigger} | ${cue.voiceDirection}] ${cue.text}`;
}

function buildFinalEscapeCondition(
  note: NotesBankItem,
  world: RoomWorld,
  levelCount = estimateLevelCountFromNote(note),
): string {
  return `Complete all ${levelCount} ${note.topic} challenge levels, collect every reward item, and activate the ${world.escapeMechanism} to escape the ${world.theme}.`;
}

function resolveRoomWorld(
  note: NotesBankItem,
  index: number,
  keywords = extractKeywords(note),
): RoomWorld {
  return applyNpcAvatarToWorld(resolveBaseRoomWorld(note, index, keywords), note, index);
}

function resolveBaseRoomWorld(
  note: NotesBankItem,
  index: number,
  keywords = extractKeywords(note),
): RoomWorld {
  const subjectKey = note.subject.toLowerCase().trim();
  const searchableContent = `${note.subject} ${note.chapter} ${note.topic} ${note.content}`.toLowerCase();
  const subjectTopicWorld = findWorldByKeywords(
    SUBJECT_TOPIC_WORLD_PRESETS[subjectKey] ?? [],
    searchableContent,
  );
  if (subjectTopicWorld) {
    return subjectTopicWorld;
  }

  const directSubjectWorld = SUBJECT_WORLD_PRESETS[subjectKey];
  if (directSubjectWorld) {
    return directSubjectWorld;
  }

  const contentWorld = findWorldByKeywords(CONTENT_WORLD_PRESETS, searchableContent);
  if (contentWorld) {
    return contentWorld;
  }

  const keywordSeed = keywords.join(" ");
  if (keywordSeed.includes("space") || keywordSeed.includes("planet") || keywordSeed.includes("orbit")) {
    return FALLBACK_WORLDS[0];
  }

  if (keywordSeed.includes("code") || keywordSeed.includes("data") || keywordSeed.includes("computer")) {
    return FALLBACK_WORLDS[1];
  }

  return FALLBACK_WORLDS[index % FALLBACK_WORLDS.length];
}

function findWorldByKeywords(rules: WorldPresetRule[], searchableContent: string): RoomWorld | null {
  const rule = rules.find(({ keywords: worldKeywords }) =>
    worldKeywords.some((keyword) => searchableContent.includes(keyword)),
  );

  return rule?.world ?? null;
}

function applyNpcAvatarToWorld(world: RoomWorld, note: NotesBankItem, index: number): RoomWorld {
  const avatar = selectNpcAvatar(note.subject, getNpcAvatarSeedParts(note, index));
  if (!avatar) {
    return world;
  }

  return {
    ...world,
    npcName: avatar.name,
    npcRole: avatar.role,
    npcDescription: avatar.description,
    npcAvatarId: avatar.id,
    npcAvatarImagePath: avatar.imagePath,
    npcAvatarAltText: avatar.altText,
  };
}

function getNpcAvatarSeedParts(note: NotesBankItem, index: number): string[] {
  return [note.subject, note.chapter, note.topic, String(index)];
}

function buildNpcAvatarChoicesForNotes(notes: NotesBankItem[], roomCount: number): object[] {
  return Array.from({ length: roomCount }, (_, index) => {
    const note = notes[index % notes.length];

    return {
      roomIndex: index,
      noteId: note.id,
      subject: note.subject,
      allowedNpcAvatars: buildAllowedNpcAvatarChoices(note),
    };
  });
}

function buildAllowedNpcAvatarChoices(note: NotesBankItem): object[] {
  return getNpcAvatarsForSubject(note.subject).map((avatar) => ({
    id: avatar.id,
    name: avatar.name,
    role: avatar.role,
    description: avatar.description,
    imagePath: avatar.imagePath,
    altText: avatar.altText,
  }));
}

async function generateRoomsWithOpenAI(
  payload: SelectedNotesPayload,
  roomCount: number,
  options: OpenAIGenerationOptions,
): Promise<GeneratedRoom[]> {
  if (options.detailLevel === "compact-openai") {
    return generateRoomsWithCompactOpenAI(payload, roomCount, options);
  }

  const response = await fetchOpenAIResponse(
    options,
    {
      model: options.model,
      input: [
        {
          role: "system",
          content: [
            "You generate only valid JSON for educational escape rooms where studying becomes a game.",
            "Return an object with a rooms array.",
            "Turn each subject and topic into a memorable game world based on the actual note content.",
            "Example direction only: Biology can become a mutant lab, History a time-travel trial, Math a dungeon puzzle, Economics a collapsing city, and Literature a haunted library.",
            "Do not force those examples if the note content suggests a better world.",
            "Every room must include a non-empty imagePrompt. Image prompt generation is mandatory and part of the room contract.",
            "Every room must include a non-empty narrationScript written for ElevenLabs eleven_v3.",
            "Every room must include an npc object with name, role, description, and an ElevenLabs-ready npc.narrationScript.",
            "Every room must include structured narration for ElevenLabs: narration.roomIntro, narration.roomComplete, and narration.levelTransitions.",
            "Every NPC must include dialogue with roomIntro, one intro/hint/success/failure set per generated level, and roomComplete.",
            "NPC identity must come only from the allowedNpcAvatars list for that room's subject. Do not invent NPC names, roles, descriptions, avatar ids, or image paths.",
            "Every narration cue must include elevenLabsModel exactly eleven_v3, voiceDirection, trigger, speaker, speakerName, text, and implementationNotes.",
            "Do not generate audio URLs or audio file paths; output scripts and voice directions only.",
            "Every room must include a roomMap that describes detailed gameplay elements and how they connect.",
            "Every roomMap must include a full layout that a game implementer can build from: zones, traversal path, spatial relationships, visual style, entry area, exit area, and interaction model.",
            "layout.traversalPath and layout.spatialRelationships must reference generated zone ids, or the reserved route anchors entryArea and exitArea.",
            "Every room must include linear levelLinks that describe how one level unlocks the next.",
            "Every question must be grounded in the selected note content, include a sourceExcerpt, learningObjective, difficulty, relatedElementId, and implementationNotes.",
            "Question prompts must be standalone concept, definition, formula, comparison, or application questions.",
            "Question prompts must not ask about authors, page numbers, chapters, source excerpts, note metadata, note formatting, or which topic controls a room.",
            "Do not quote raw source excerpts in player-facing question prompts; use sourceExcerpt only as hidden grounding metadata.",
            "Do not include markdown, comments, or extra prose.",
          ].join(" "),
        },
        {
          role: "user",
          content: JSON.stringify({
            selectedNotesPayload: payload,
            roomCount,
            npcAvatarChoices: buildNpcAvatarChoicesForNotes(payload.selectedNotes, roomCount),
            rules: [
              "Generate exactly roomCount rooms, between 1 and 5.",
              "Each room must have 3 to 8 levels based on note density and difficulty.",
              "Level numbers must be sequential starting at 1.",
              "Each level must have 5 to 7 questions.",
              "Each level must include settingDescription, layoutDescription, entryCondition, exitCondition, linkedElementIds, playerActions, successCriteria, failureState, and developerNotes.",
              "Each question must include prompt, acceptedAnswers, hint, explanation, sourceExcerpt, learningObjective, difficulty, relatedElementId, implementationNotes, and xpReward.",
              "Questions must test the actual selected note content, not only metadata such as subject or chapter.",
              "Questions must test concepts only: definitions, equations, relationships, comparisons, conditions, and applications.",
              "Never ask who wrote the notes, which page the content is on, which chapter to open, which topic controls the room, or to name a term from an excerpt.",
              "Never include phrases like clue scan, source fragment, source excerpt, selected note, knowledge bank, or page in a question prompt.",
              "Each roomMap must include gameplay props such as entry locks, clue objects, puzzle locks, reward items, NPC guidance, and final exits when applicable.",
              "Each roomMap layout must describe every level zone, each zone's placement, visualDescription, interactableElementIds, and the traversalPath through the room.",
              "layout.traversalPath and layout.spatialRelationships must reference generated zone ids, or the reserved route anchors entryArea and exitArea.",
              "Each roomMap element must have a stable id. Every linkedElementIds, elementConnection endpoint, levelLink requiredElementId, and relatedQuestionIds entry must reference an id that exists in the same room.",
              "Use elementConnections with relationships reveals, guides, unlocks, and rewards to describe how room elements depend on each other.",
              "Use spatialRelationships inside roomMap.layout to explain where zones sit relative to each other and which reward unlocks movement between them.",
              "Use levelLinks to connect adjacent levels linearly. Do not skip level numbers or create branching paths.",
              "Each room must include imagePrompt for gpt-image-2 style generation.",
              "Each room must include narrationScript for ElevenLabs eleven_v3 narration.",
              "Each room must include an NPC guide with its own narrationScript.",
              "If allowedNpcAvatars is non-empty for the room, npc.name, npc.role, npc.description, npc.avatarId, npc.avatarImagePath, npc.avatarAltText, and NPC cue speakerName must match one listed avatar exactly.",
              "Each room must include structured ElevenLabs narration cues and NPC dialogue. Generate one NPC intro, hint, success, and failure line for every generated level.",
              "Narration cue text should be ready for ElevenLabs, but do not include audio URLs or generated audio files.",
              "The theme, storyIntro, finalEscapeCondition, and imagePrompt must all reflect the chosen game world.",
              "Use the amount and density of extracted note content to decide room coverage.",
            ],
          }),
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "generated_rooms",
          strict: true,
          schema: buildGeneratedRoomsSchema(roomCount),
        },
      },
    },
    getOpenAIRequestTimeoutMs(options),
  );

  if (!response.ok) {
    throw await buildOpenAIStatusError(response, "OpenAI request failed");
  }

  const data = await response.json();
  const parsed = extractGeneratedRoomsPayload(data);
  return parsed.rooms;
}

async function generateRoomsWithCompactOpenAI(
  payload: SelectedNotesPayload,
  roomCount: number,
  options: OpenAIGenerationOptions,
): Promise<GeneratedRoom[]> {
  const targets = buildCompactRoomTargets(payload.selectedNotes, roomCount, options);
  const rooms: GeneratedRoom[] = [];

  for (const target of targets) {
    const room = await generateSingleCompactRoomWithOpenAI(target, options);
    rooms.push(room);
  }

  return rooms;
}

function buildCompactRoomTargets(
  notes: NotesBankItem[],
  roomCount: number,
  options: OpenAIGenerationOptions,
): RoomGenerationTarget[] {
  const maxLevelsPerRoom = options.maxLevelsPerRoom ?? DEFAULT_COMPACT_MAX_LEVELS_PER_ROOM;
  const maxQuestionsPerLevel = options.maxQuestionsPerLevel ?? DEFAULT_COMPACT_MAX_QUESTIONS_PER_LEVEL;

  return notes.slice(0, roomCount).map((note, index) =>
    applyCompactRoomGuardrails(
      {
        note,
        roomIndex: index,
        levelCount: estimateLevelCountFromNote(note, maxLevelsPerRoom),
        questionsPerLevel: estimateQuestionsPerLevelFromNote(note, maxQuestionsPerLevel),
      },
      getMaxQuestionSlotsPerRoom(options),
    ),
  );
}

async function generateSingleCompactRoomWithOpenAI(
  target: RoomGenerationTarget,
  options: OpenAIGenerationOptions,
): Promise<GeneratedRoom> {
  const maxAttempts = getOpenAIMaxAttempts(options);
  let lastError: unknown;

  for (let attemptIndex = 0; attemptIndex < maxAttempts; attemptIndex += 1) {
    const attemptTarget = applyCompactRoomRetryGuardrails(target, options, attemptIndex);
    const inputChars = getOpenAIInputCharBudget(options, attemptIndex);

    try {
      return await requestSingleCompactRoomWithOpenAI(attemptTarget, options, inputChars);
    } catch (error) {
      lastError = error;

      if (attemptIndex === maxAttempts - 1 || !isRetriableOpenAIError(error)) {
        break;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function requestSingleCompactRoomWithOpenAI(
  target: RoomGenerationTarget,
  options: OpenAIGenerationOptions,
  maxInputChars: number,
): Promise<GeneratedRoom> {
  const noteContext = buildCompactNoteContext(
    target.note,
    target.levelCount,
    target.questionsPerLevel,
    maxInputChars,
  );
  const response = await fetchOpenAIResponse(
    options,
    {
      model: options.model,
      input: [
        {
          role: "system",
          content: [
            "You generate only valid JSON for one educational escape room.",
            "Return an object with a rooms array containing exactly one room.",
            "Use the note summary, source excerpts, and key terms as the complete source of truth.",
            "Make the room creative and game-like, but keep descriptions compact enough for reliable JSON generation.",
            "Every question must test the provided source material and include sourceExcerpt, learningObjective, difficulty, relatedElementId, and implementationNotes.",
            "Question prompts must be standalone concept, definition, formula, comparison, or application questions.",
            "Question prompts must not ask about authors, page numbers, chapters, source excerpts, note metadata, note formatting, or which topic controls a room.",
            "Do not quote raw source excerpts in player-facing question prompts; use sourceExcerpt only as hidden grounding metadata.",
            "Every room must include structured narration for ElevenLabs: narration.roomIntro, narration.roomComplete, and narration.levelTransitions.",
            "Every NPC must include dialogue with roomIntro, one intro/hint/success/failure set per generated level, and roomComplete.",
            "NPC identity must come only from the allowedNpcAvatars list for the note subject. Do not invent NPC names, roles, descriptions, avatar ids, or image paths.",
            "Every narration cue must include elevenLabsModel exactly eleven_v3, voiceDirection, trigger, speaker, speakerName, text, and implementationNotes.",
            "Do not generate audio URLs or audio file paths; output scripts and voice directions only.",
            "Every room must include a buildable roomMap.layout, roomMap.elements, roomMap.elementConnections, and linear levelLinks.",
            "layout.traversalPath and layout.spatialRelationships must reference generated zone ids, or the reserved route anchors entryArea and exitArea.",
            "Do not include markdown, comments, or extra prose.",
          ].join(" "),
        },
        {
          role: "user",
          content: JSON.stringify({
            note: noteContext,
            roomIndex: target.roomIndex,
            allowedNpcAvatars: buildAllowedNpcAvatarChoices(target.note),
            rules: [
              "Generate exactly 1 room.",
              `Generate exactly ${target.levelCount} levels. This number was computed locally from note length and difficulty.`,
              `Generate exactly ${target.questionsPerLevel} questions per level. This number was computed locally from note length and difficulty.`,
              "Level numbers must be sequential starting at 1.",
              "Keep descriptions concise but implementation-ready.",
              "Questions must test concepts only: definitions, equations, relationships, comparisons, conditions, and applications.",
              "Never ask who wrote the notes, which page the content is on, which chapter to open, which topic controls the room, or to name a term from an excerpt.",
              "Never include phrases like clue scan, source fragment, source excerpt, selected note, knowledge bank, or page in a question prompt.",
              "Each level must include settingDescription, layoutDescription, entryCondition, exitCondition, linkedElementIds, playerActions, successCriteria, failureState, developerNotes, questions, rewardItem, xpReward, and unlocks.",
              "Each roomMap layout must describe every level zone, traversalPath, spatialRelationships, entryArea, exitArea, visualStyle, and interactionModel.",
              "layout.traversalPath and layout.spatialRelationships may include only generated zone ids plus the reserved route anchors entryArea and exitArea.",
              "Use stable IDs for room elements, level links, and related question references.",
              "Each room should have an NPC guide and an ElevenLabs-ready narrationScript.",
              "If allowedNpcAvatars is non-empty, npc.name, npc.role, npc.description, npc.avatarId, npc.avatarImagePath, npc.avatarAltText, and NPC cue speakerName must match one listed avatar exactly.",
              "Each room must include structured ElevenLabs narration cues and NPC dialogue. Generate one NPC intro, hint, success, and failure line for every generated level.",
              "Narration cue text should be ready for ElevenLabs, but do not include audio URLs or generated audio files.",
              "The output must be valid against the provided JSON schema.",
            ],
          }),
        },
      ],
      max_output_tokens: estimateCompactRoomMaxOutputTokens(target),
      text: {
        format: {
          type: "json_schema",
          name: "generated_compact_room",
          strict: true,
          schema: buildGeneratedRoomsSchema(1, {
            exactLevelCount: target.levelCount,
            exactQuestionsPerLevel: target.questionsPerLevel,
          }),
        },
      },
    },
    getOpenAIRequestTimeoutMs(options),
  );

  if (!response.ok) {
    throw await buildOpenAIStatusError(response, "OpenAI room request failed");
  }

  const data = await response.json();
  const parsed = extractGeneratedRoomsPayload(data);
  return validateGeneratedRooms(parsed.rooms, 1)[0];
}

function applyCompactRoomGuardrails(
  target: RoomGenerationTarget,
  maxQuestionSlotsPerRoom: number,
): RoomGenerationTarget {
  let levelCount = target.levelCount;
  let questionsPerLevel = target.questionsPerLevel;
  const minimumSlots = MIN_LEVELS_PER_ROOM * MIN_QUESTIONS_PER_LEVEL;
  const slotLimit = Math.max(maxQuestionSlotsPerRoom, minimumSlots);

  while (levelCount * questionsPerLevel > slotLimit) {
    if (questionsPerLevel > MIN_QUESTIONS_PER_LEVEL && questionsPerLevel >= levelCount) {
      questionsPerLevel -= 1;
      continue;
    }

    if (levelCount > MIN_LEVELS_PER_ROOM) {
      levelCount -= 1;
      continue;
    }

    if (questionsPerLevel > MIN_QUESTIONS_PER_LEVEL) {
      questionsPerLevel -= 1;
      continue;
    }

    break;
  }

  return {
    ...target,
    levelCount,
    questionsPerLevel,
  };
}

function applyCompactRoomRetryGuardrails(
  target: RoomGenerationTarget,
  options: OpenAIGenerationOptions,
  attemptIndex: number,
): RoomGenerationTarget {
  const maxQuestionSlots = getMaxQuestionSlotsPerRoom(options);
  const retrySlotLimit = Math.floor(maxQuestionSlots * Math.pow(OPENAI_RETRY_BUDGET_DECAY, attemptIndex));

  return applyCompactRoomGuardrails(target, retrySlotLimit);
}

function getMaxQuestionSlotsPerRoom(options: OpenAIGenerationOptions): number {
  const minimumSlots = MIN_LEVELS_PER_ROOM * MIN_QUESTIONS_PER_LEVEL;

  return Math.max(
    minimumSlots,
    options.maxQuestionSlotsPerRoom ?? DEFAULT_COMPACT_MAX_QUESTION_SLOTS_PER_ROOM,
  );
}

function getOpenAIMaxAttempts(options: OpenAIGenerationOptions): number {
  const retryCount = Math.max(0, options.openAIMaxRetries ?? DEFAULT_OPENAI_MAX_RETRIES);

  return retryCount + 1;
}

function getOpenAIRequestTimeoutMs(options: OpenAIGenerationOptions): number {
  return Math.max(5_000, options.openAIRequestTimeoutMs ?? DEFAULT_OPENAI_REQUEST_TIMEOUT_MS);
}

function getOpenAIInputCharBudget(options: OpenAIGenerationOptions, attemptIndex: number): number {
  const baseInputChars = options.maxInputCharsPerRoom ?? DEFAULT_COMPACT_INPUT_CHARS_PER_ROOM;
  const attemptInputChars = Math.floor(baseInputChars * Math.pow(OPENAI_RETRY_BUDGET_DECAY, attemptIndex));

  return Math.max(MIN_COMPACT_INPUT_CHARS_PER_ROOM, attemptInputChars);
}

function estimateCompactRoomMaxOutputTokens(target: RoomGenerationTarget): number {
  const questionSlots = target.levelCount * target.questionsPerLevel;
  const estimatedTokens = 3000 + target.levelCount * 1400 + questionSlots * 420;

  return clamp(estimatedTokens, 8000, 16_000);
}

async function fetchOpenAIResponse(
  options: OpenAIGenerationOptions,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<Response> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId =
    controller === null
      ? null
      : setTimeout(() => {
          controller.abort(new Error(`OpenAI request timed out after ${timeoutMs}ms.`));
        }, timeoutMs);

  try {
    return await options.fetchImpl("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
  } catch (error) {
    throw normalizeOpenAIError(error, timeoutMs);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}

async function buildOpenAIStatusError(response: Response, message: string): Promise<Error> {
  const bodyPreview = await response
    .text()
    .then((body) => truncateForPrompt(body, 400))
    .catch(() => "");
  const error = new Error(`${message} with status ${response.status}.${bodyPreview ? ` ${bodyPreview}` : ""}`);

  return Object.assign(error, { status: response.status });
}

function normalizeOpenAIError(error: unknown, timeoutMs: number): Error {
  if (error instanceof Error) {
    const cause = error.cause as { code?: string; message?: string } | undefined;
    const isAbort =
      error.name === "AbortError" ||
      cause?.code === "ABORT_ERR" ||
      error.message.toLowerCase().includes("aborted");

    if (isAbort) {
      return Object.assign(new Error(`OpenAI request timed out after ${timeoutMs}ms.`), {
        cause: error,
        code: "OPENAI_TIMEOUT",
      });
    }

    return error;
  }

  return new Error(String(error));
}

function isRetriableOpenAIError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const retryableStatus = (error as Error & { status?: number }).status;
  if (
    retryableStatus === 408 ||
    retryableStatus === 409 ||
    retryableStatus === 429 ||
    (typeof retryableStatus === "number" && retryableStatus >= 500)
  ) {
    return true;
  }

  const cause = error.cause as { code?: string; message?: string } | undefined;
  const message = `${error.name} ${error.message} ${cause?.code ?? ""} ${cause?.message ?? ""}`.toLowerCase();

  return (
    message.includes("openai_timeout") ||
    message.includes("timed out") ||
    message.includes("timeout") ||
    message.includes("fetch failed") ||
    message.includes("econnreset") ||
    message.includes("etimedout") ||
    message.includes("econnrefused") ||
    message.includes("socket hang up")
  );
}

function validateGeneratedRooms(
  rooms: GeneratedRoom[],
  expectedRoomCount: number,
): GeneratedRoom[] {
  if (!Array.isArray(rooms)) {
    throw new Error("generated-rooms.json must be an array of rooms.");
  }

  if (rooms.length !== expectedRoomCount) {
    throw new Error(`Expected ${expectedRoomCount} rooms, received ${rooms.length}.`);
  }

  for (const room of rooms) {
    if (
      !room.roomId ||
      !room.subject ||
      !room.chapter ||
      !room.topic ||
      !room.theme ||
      !room.storyIntro ||
      !room.narrationScript ||
      !room.finalEscapeCondition
    ) {
      throw new Error(
        "Every room must include roomId, subject, chapter, topic, theme, storyIntro, narrationScript, and finalEscapeCondition.",
      );
    }

    if (!room.imagePrompt || room.imagePrompt.trim().length < 20) {
      throw new Error("Every room must include a meaningful imagePrompt.");
    }

    if (room.narrationScript.trim().length < 40) {
      throw new Error("Every room must include a meaningful ElevenLabs narrationScript.");
    }

    if (
      !room.npc ||
      !room.npc.name ||
      !room.npc.role ||
      !room.npc.description ||
      !room.npc.narrationScript ||
      room.npc.narrationScript.trim().length < 30
    ) {
      throw new Error("Every room must include an NPC with name, role, description, and narrationScript.");
    }

    if (
      !Array.isArray(room.levels) ||
      room.levels.length < MIN_LEVELS_PER_ROOM ||
      room.levels.length > MAX_LEVELS_PER_ROOM
    ) {
      throw new Error(
        `Room ${room.roomId} must include ${MIN_LEVELS_PER_ROOM} to ${MAX_LEVELS_PER_ROOM} levels.`,
      );
    }

    const questionIds = new Set<string>();
    for (const [levelIndex, level] of room.levels.entries()) {
      const expectedLevelNumber = levelIndex + 1;
      if (level.levelNumber !== expectedLevelNumber) {
        throw new Error(`Room ${room.roomId} levels must be sequential starting at 1.`);
      }

      if (
        !level.objective ||
        !level.settingDescription ||
        !level.layoutDescription ||
        !level.entryCondition ||
        !level.exitCondition ||
        !Array.isArray(level.linkedElementIds) ||
        !Array.isArray(level.playerActions) ||
        level.playerActions.length === 0 ||
        !Array.isArray(level.successCriteria) ||
        level.successCriteria.length === 0 ||
        !level.failureState ||
        !Array.isArray(level.developerNotes) ||
        !level.rewardItem ||
        typeof level.xpReward !== "number" ||
        !Array.isArray(level.unlocks)
      ) {
        throw new Error(`Room ${room.roomId} level ${level.levelNumber} is missing required level details.`);
      }

      if (
        !Array.isArray(level.questions) ||
        level.questions.length < MIN_QUESTIONS_PER_LEVEL ||
        level.questions.length > MAX_QUESTIONS_PER_LEVEL
      ) {
        throw new Error(
          `Room ${room.roomId} level ${level.levelNumber} must include ${MIN_QUESTIONS_PER_LEVEL} to ${MAX_QUESTIONS_PER_LEVEL} questions.`,
        );
      }

      for (const question of level.questions) {
        if (
          !question.id ||
          !question.prompt ||
          !Array.isArray(question.acceptedAnswers) ||
          question.acceptedAnswers.length === 0 ||
          !question.hint ||
          !question.explanation ||
          !question.sourceExcerpt ||
          !question.learningObjective ||
          !["Easy", "Medium", "Hard"].includes(question.difficulty) ||
          !question.implementationNotes ||
          typeof question.xpReward !== "number"
        ) {
          throw new Error(`Room ${room.roomId} contains an invalid question.`);
        }

        validateConceptOnlyQuestion(room, level, question);
        questionIds.add(question.id);
      }
    }

    if (
      !room.roomMap ||
      !room.roomMap.overview ||
      !room.roomMap.layout ||
      !Array.isArray(room.roomMap.elements) ||
      !Array.isArray(room.roomMap.elementConnections) ||
      !Array.isArray(room.roomMap.implementationNotes)
    ) {
      throw new Error(
        `Room ${room.roomId} must include a roomMap with overview, layout, elements, elementConnections, and implementationNotes.`,
      );
    }

    const layout = room.roomMap.layout;
    if (
      !layout.overview ||
      !layout.entryArea ||
      !layout.exitArea ||
      !layout.visualStyle ||
      !Array.isArray(layout.traversalPath) ||
      !Array.isArray(layout.zones) ||
      !Array.isArray(layout.spatialRelationships) ||
      !layout.interactionModel
    ) {
      throw new Error(`Room ${room.roomId} must include a detailed roomMap.layout.`);
    }

    const elementIds = new Set<string>();
    for (const element of room.roomMap.elements) {
      if (
        !element.id ||
        !element.name ||
        !element.description ||
        !element.gameplayPurpose ||
        !Array.isArray(element.relatedQuestionIds) ||
        !["room", "level"].includes(element.scope) ||
        !(ROOM_ELEMENT_TYPES as readonly string[]).includes(element.type)
      ) {
        throw new Error(`Room ${room.roomId} contains an invalid roomMap element.`);
      }

      if (elementIds.has(element.id)) {
        throw new Error(`Room ${room.roomId} contains duplicate roomMap element id ${element.id}.`);
      }

      if (
        element.scope === "level" &&
        (typeof element.levelNumber !== "number" ||
          element.levelNumber < 1 ||
          element.levelNumber > room.levels.length)
      ) {
        throw new Error(`Room ${room.roomId} contains a level-scoped element outside the generated level range.`);
      }

      for (const questionId of element.relatedQuestionIds) {
        if (!questionIds.has(questionId)) {
          throw new Error(`Room ${room.roomId} element ${element.id} references unknown question ${questionId}.`);
        }
      }

      elementIds.add(element.id);
    }

    const zoneIds = new Set<string>();
    for (const zone of layout.zones) {
      if (
        !zone.id ||
        !zone.name ||
        !zone.purpose ||
        !zone.visualDescription ||
        !zone.placement ||
        !Array.isArray(zone.interactableElementIds)
      ) {
        throw new Error(`Room ${room.roomId} contains an invalid layout zone.`);
      }

      if (
        typeof zone.levelNumber === "number" &&
        (zone.levelNumber < 1 || zone.levelNumber > room.levels.length)
      ) {
        throw new Error(`Room ${room.roomId} contains a layout zone outside the generated level range.`);
      }

      for (const elementId of zone.interactableElementIds) {
        if (!elementIds.has(elementId)) {
          throw new Error(`Room ${room.roomId} layout zone ${zone.id} references unknown element ${elementId}.`);
        }
      }

      zoneIds.add(zone.id);
    }

    const routeNodeIds = new Set<string>([...zoneIds, ...LAYOUT_ROUTE_ANCHORS]);

    for (const zoneId of layout.traversalPath) {
      if (!routeNodeIds.has(zoneId)) {
        throw new Error(`Room ${room.roomId} traversalPath references unknown route node ${zoneId}.`);
      }
    }

    for (const spatialRelationship of layout.spatialRelationships) {
      if (
        !routeNodeIds.has(spatialRelationship.fromZoneId) ||
        !routeNodeIds.has(spatialRelationship.toZoneId) ||
        !spatialRelationship.description ||
        !(SPATIAL_RELATIONSHIPS as readonly string[]).includes(spatialRelationship.relationship)
      ) {
        throw new Error(`Room ${room.roomId} contains an invalid spatial relationship.`);
      }

      if (
        spatialRelationship.requiredUnlockElementId &&
        !elementIds.has(spatialRelationship.requiredUnlockElementId)
      ) {
        throw new Error(`Room ${room.roomId} spatial relationship references an unknown unlock element.`);
      }
    }

    for (const level of room.levels) {
      if (level.linkedElementIds.length === 0) {
        throw new Error(`Room ${room.roomId} level ${level.levelNumber} must link to at least one room element.`);
      }

      for (const elementId of level.linkedElementIds) {
        if (!elementIds.has(elementId)) {
          throw new Error(`Room ${room.roomId} level ${level.levelNumber} references unknown element ${elementId}.`);
        }
      }
    }

    for (const level of room.levels) {
      for (const question of level.questions) {
        if (question.relatedElementId && !elementIds.has(question.relatedElementId)) {
          throw new Error(`Room ${room.roomId} question ${question.id} references unknown element ${question.relatedElementId}.`);
        }
      }
    }

    validateRoomNarration(room, elementIds);

    for (const connection of room.roomMap.elementConnections) {
      if (
        !connection.fromElementId ||
        !connection.toElementId ||
        !connection.description ||
        !(ELEMENT_RELATIONSHIPS as readonly string[]).includes(connection.relationship)
      ) {
        throw new Error(`Room ${room.roomId} contains an invalid element connection.`);
      }

      if (!elementIds.has(connection.fromElementId) || !elementIds.has(connection.toElementId)) {
        throw new Error(`Room ${room.roomId} contains an element connection with an unknown endpoint.`);
      }
    }

    if (!Array.isArray(room.levelLinks) || room.levelLinks.length !== room.levels.length - 1) {
      throw new Error(`Room ${room.roomId} must include one linear levelLink between each adjacent level.`);
    }

    for (const [linkIndex, levelLink] of room.levelLinks.entries()) {
      const expectedFromLevel = linkIndex + 1;
      const expectedToLevel = linkIndex + 2;

      if (
        levelLink.fromLevelNumber !== expectedFromLevel ||
        levelLink.toLevelNumber !== expectedToLevel ||
        !elementIds.has(levelLink.requiredElementId) ||
        !levelLink.unlockCondition ||
        !levelLink.transitionDescription
      ) {
        throw new Error(`Room ${room.roomId} contains an invalid levelLink.`);
      }
    }
  }

  return rooms;
}

function validateRoomNarration(room: GeneratedRoom, elementIds: Set<string>): void {
  if (
    !room.narration ||
    !room.narration.roomIntro ||
    !room.narration.roomComplete ||
    !Array.isArray(room.narration.levelTransitions) ||
    !Array.isArray(room.narration.implementationNotes) ||
    room.narration.implementationNotes.length === 0
  ) {
    throw new Error(`Room ${room.roomId} must include structured ElevenLabs narration.`);
  }

  validateNarrationCue(room, room.narration.roomIntro, elementIds, "narrator", "room-intro");
  validateNarrationCue(room, room.narration.roomComplete, elementIds, "narrator", "room-complete");

  if (room.narration.levelTransitions.length !== room.levels.length - 1) {
    throw new Error(`Room ${room.roomId} must include one narrator transition cue between each adjacent level.`);
  }

  for (const [index, cue] of room.narration.levelTransitions.entries()) {
    validateNarrationCue(room, cue, elementIds, "narrator", "level-transition", index + 1);
  }

  if (
    !room.npc.dialogue ||
    !room.npc.dialogue.roomIntro ||
    !room.npc.dialogue.roomComplete ||
    !Array.isArray(room.npc.dialogue.levels)
  ) {
    throw new Error(`Room ${room.roomId} NPC must include structured dialogue.`);
  }

  validateNarrationCue(room, room.npc.dialogue.roomIntro, elementIds, "npc", "room-intro");
  validateNarrationCue(room, room.npc.dialogue.roomComplete, elementIds, "npc", "room-complete");

  if (room.npc.dialogue.levels.length !== room.levels.length) {
    throw new Error(`Room ${room.roomId} NPC dialogue must include one dialogue set per generated level.`);
  }

  for (const [index, dialogue] of room.npc.dialogue.levels.entries()) {
    const expectedLevelNumber = index + 1;
    if (dialogue.levelNumber !== expectedLevelNumber) {
      throw new Error(`Room ${room.roomId} NPC dialogue levels must be sequential starting at 1.`);
    }

    validateNarrationCue(room, dialogue.intro, elementIds, "npc", "level-intro", expectedLevelNumber);
    validateNarrationCue(room, dialogue.hint, elementIds, "npc", "level-hint", expectedLevelNumber);
    validateNarrationCue(room, dialogue.success, elementIds, "npc", "level-success", expectedLevelNumber);
    validateNarrationCue(room, dialogue.failure, elementIds, "npc", "level-failure", expectedLevelNumber);
  }
}

function validateNarrationCue(
  room: GeneratedRoom,
  cue: NarrationCue,
  elementIds: Set<string>,
  expectedSpeaker?: NarrationCue["speaker"],
  expectedTrigger?: NarrationCue["trigger"],
  expectedLevelNumber?: number,
): void {
  if (
    !cue ||
    !cue.id ||
    !cue.speakerName ||
    !cue.text ||
    !cue.voiceDirection ||
    !cue.implementationNotes ||
    cue.elevenLabsModel !== ELEVENLABS_MODEL ||
    !(NARRATION_SPEAKERS as readonly string[]).includes(cue.speaker) ||
    !(NARRATION_TRIGGERS as readonly string[]).includes(cue.trigger)
  ) {
    throw new Error(`Room ${room.roomId} contains an invalid ElevenLabs narration cue.`);
  }

  if (expectedSpeaker && cue.speaker !== expectedSpeaker) {
    throw new Error(`Room ${room.roomId} narration cue ${cue.id} has the wrong speaker.`);
  }

  if (expectedTrigger && cue.trigger !== expectedTrigger) {
    throw new Error(`Room ${room.roomId} narration cue ${cue.id} has the wrong trigger.`);
  }

  if (
    typeof cue.levelNumber === "number" &&
    (cue.levelNumber < 1 || cue.levelNumber > room.levels.length)
  ) {
    throw new Error(`Room ${room.roomId} narration cue ${cue.id} references a level outside the generated range.`);
  }

  if (expectedLevelNumber !== undefined && cue.levelNumber !== expectedLevelNumber) {
    throw new Error(`Room ${room.roomId} narration cue ${cue.id} must be linked to level ${expectedLevelNumber}.`);
  }

  if (cue.relatedElementId && !elementIds.has(cue.relatedElementId)) {
    throw new Error(`Room ${room.roomId} narration cue ${cue.id} references unknown element ${cue.relatedElementId}.`);
  }
}

function validateConceptOnlyQuestion(room: GeneratedRoom, level: Level, question: Question): void {
  const prompt = question.prompt.trim();
  const matchedPattern = NON_CONCEPT_PROMPT_PATTERNS.find((pattern) => pattern.test(prompt));

  if (matchedPattern) {
    throw new Error(
      `Room ${room.roomId} level ${level.levelNumber} question ${question.id} is not a concept-only learning question.`,
    );
  }
}

function extractGeneratedRoomsPayload(data: unknown): { rooms: GeneratedRoom[] } {
  if (isRoomsPayload(data)) {
    return data;
  }

  const maybeOutputText = data as { output_text?: string };
  if (typeof maybeOutputText.output_text === "string") {
    const parsed = JSON.parse(maybeOutputText.output_text);
    if (isRoomsPayload(parsed)) {
      return parsed;
    }
  }

  const output = (data as { output?: Array<{ content?: Array<{ text?: string }> }> }).output;
  const text = output
    ?.flatMap((item) => item.content ?? [])
    .map((content) => content.text)
    .filter((value): value is string => typeof value === "string")
    .join("");

  if (text) {
    const parsed = JSON.parse(text);
    if (isRoomsPayload(parsed)) {
      return parsed;
    }
  }

  throw new Error("OpenAI response did not contain a generated rooms payload.");
}

function buildCompactNoteContext(
  note: NotesBankItem,
  levelCount: number,
  questionsPerLevel: number,
  maxInputChars: number,
) {
  const sentences = extractSentences(note.content);
  const sourceExcerpts = pickRepresentativeExcerpts(sentences, levelCount, questionsPerLevel);
  const compactContent = truncateForPrompt(note.content, maxInputChars);

  return {
    id: note.id,
    subject: note.subject,
    chapter: note.chapter,
    topic: note.topic,
    difficulty: note.difficulty,
    wordCount: countWords(note.content),
    targetLevelCount: levelCount,
    targetQuestionsPerLevel: questionsPerLevel,
    keyTerms: extractKeywords(note),
    sourceExcerpts,
    compactContent,
  };
}

function pickRepresentativeExcerpts(
  sentences: string[],
  levelCount: number,
  questionsPerLevel: number,
): string[] {
  const safeSentences = sentences.length > 0 ? sentences : [];
  const targetCount = clamp(levelCount * questionsPerLevel, 8, 36);

  if (safeSentences.length <= targetCount) {
    return safeSentences;
  }

  return Array.from({ length: targetCount }, (_, index) => {
    const sentenceIndex = Math.floor((index * safeSentences.length) / targetCount);
    return safeSentences[sentenceIndex];
  });
}

function isRoomsPayload(value: unknown): value is { rooms: GeneratedRoom[] } {
  return Boolean(
    value &&
      typeof value === "object" &&
      Array.isArray((value as { rooms?: unknown }).rooms),
  );
}

function buildGeneratedRoomsSchema(
  roomCount: number,
  constraints: {
    exactLevelCount?: number;
    exactQuestionsPerLevel?: number;
  } = {},
) {
  const minLevels = constraints.exactLevelCount ?? MIN_LEVELS_PER_ROOM;
  const maxLevels = constraints.exactLevelCount ?? MAX_LEVELS_PER_ROOM;
  const minQuestions = constraints.exactQuestionsPerLevel ?? MIN_QUESTIONS_PER_LEVEL;
  const maxQuestions = constraints.exactQuestionsPerLevel ?? MAX_QUESTIONS_PER_LEVEL;
  const questionSchema = {
    type: "object",
    additionalProperties: false,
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
    properties: {
      id: { type: "string" },
      prompt: { type: "string" },
      acceptedAnswers: { type: "array", items: { type: "string" }, minItems: 1 },
      hint: { type: "string" },
      explanation: { type: "string" },
      sourceExcerpt: { type: "string" },
      learningObjective: { type: "string" },
      difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
      relatedElementId: {
        anyOf: [
          { type: "string" },
          { type: "null" },
        ],
      },
      implementationNotes: { type: "string" },
      xpReward: { type: "number" },
    },
  };
  const levelSchema = {
    type: "object",
    additionalProperties: false,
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
    properties: {
      levelNumber: { type: "integer", enum: LEVEL_NUMBER_VALUES },
      objective: { type: "string" },
      settingDescription: { type: "string" },
      layoutDescription: { type: "string" },
      entryCondition: { type: "string" },
      exitCondition: { type: "string" },
      linkedElementIds: { type: "array", items: { type: "string" }, minItems: 1 },
      playerActions: { type: "array", items: { type: "string" }, minItems: 1 },
      successCriteria: { type: "array", items: { type: "string" }, minItems: 1 },
      failureState: { type: "string" },
      developerNotes: { type: "array", items: { type: "string" }, minItems: 1 },
      rewardItem: { type: "string" },
      xpReward: { type: "number" },
      unlocks: { type: "array", items: { type: "string" } },
      questions: {
        type: "array",
        minItems: minQuestions,
        maxItems: maxQuestions,
        items: questionSchema,
      },
    },
  };
  const roomElementSchema = {
    type: "object",
    additionalProperties: false,
    required: [
      "id",
      "name",
      "type",
      "scope",
      "levelNumber",
      "description",
      "gameplayPurpose",
      "relatedQuestionIds",
    ],
    properties: {
      id: { type: "string" },
      name: { type: "string" },
      type: { type: "string", enum: ROOM_ELEMENT_TYPES },
      scope: { type: "string", enum: ["room", "level"] },
      levelNumber: {
        anyOf: [
          { type: "integer", enum: LEVEL_NUMBER_VALUES },
          { type: "null" },
        ],
      },
      description: { type: "string" },
      gameplayPurpose: { type: "string" },
      relatedQuestionIds: { type: "array", items: { type: "string" } },
    },
  };
  const elementConnectionSchema = {
    type: "object",
    additionalProperties: false,
    required: ["fromElementId", "toElementId", "relationship", "description"],
    properties: {
      fromElementId: { type: "string" },
      toElementId: { type: "string" },
      relationship: { type: "string", enum: ELEMENT_RELATIONSHIPS },
      description: { type: "string" },
    },
  };
  const roomZoneSchema = {
    type: "object",
    additionalProperties: false,
    required: [
      "id",
      "name",
      "levelNumber",
      "purpose",
      "visualDescription",
      "placement",
      "interactableElementIds",
    ],
    properties: {
      id: { type: "string" },
      name: { type: "string" },
      levelNumber: {
        anyOf: [
          { type: "integer", enum: LEVEL_NUMBER_VALUES },
          { type: "null" },
        ],
      },
      purpose: { type: "string" },
      visualDescription: { type: "string" },
      placement: { type: "string" },
      interactableElementIds: { type: "array", items: { type: "string" } },
    },
  };
  const spatialRelationshipSchema = {
    type: "object",
    additionalProperties: false,
    required: ["fromZoneId", "toZoneId", "relationship", "requiredUnlockElementId", "description"],
    properties: {
      fromZoneId: { type: "string" },
      toZoneId: { type: "string" },
      relationship: { type: "string", enum: SPATIAL_RELATIONSHIPS },
      requiredUnlockElementId: {
        anyOf: [
          { type: "string" },
          { type: "null" },
        ],
      },
      description: { type: "string" },
    },
  };
  const roomLayoutSchema = {
    type: "object",
    additionalProperties: false,
    required: [
      "overview",
      "entryArea",
      "exitArea",
      "visualStyle",
      "traversalPath",
      "zones",
      "spatialRelationships",
      "interactionModel",
    ],
    properties: {
      overview: { type: "string" },
      entryArea: { type: "string" },
      exitArea: { type: "string" },
      visualStyle: { type: "string" },
      traversalPath: { type: "array", items: { type: "string" }, minItems: 1 },
      zones: { type: "array", items: roomZoneSchema, minItems: 1 },
      spatialRelationships: { type: "array", items: spatialRelationshipSchema },
      interactionModel: { type: "string" },
    },
  };
  const narrationCueSchema = {
    type: "object",
    additionalProperties: false,
    required: [
      "id",
      "speaker",
      "speakerName",
      "trigger",
      "levelNumber",
      "relatedElementId",
      "text",
      "voiceDirection",
      "elevenLabsModel",
      "implementationNotes",
    ],
    properties: {
      id: { type: "string" },
      speaker: { type: "string", enum: NARRATION_SPEAKERS },
      speakerName: { type: "string" },
      trigger: { type: "string", enum: NARRATION_TRIGGERS },
      levelNumber: {
        anyOf: [
          { type: "integer", enum: LEVEL_NUMBER_VALUES },
          { type: "null" },
        ],
      },
      relatedElementId: {
        anyOf: [
          { type: "string" },
          { type: "null" },
        ],
      },
      text: { type: "string" },
      voiceDirection: { type: "string" },
      elevenLabsModel: { type: "string", enum: [ELEVENLABS_MODEL] },
      implementationNotes: { type: "string" },
    },
  };
  const roomNarrationSchema = {
    type: "object",
    additionalProperties: false,
    required: ["roomIntro", "roomComplete", "levelTransitions", "implementationNotes"],
    properties: {
      roomIntro: narrationCueSchema,
      roomComplete: narrationCueSchema,
      levelTransitions: {
        type: "array",
        minItems: minLevels - 1,
        maxItems: maxLevels - 1,
        items: narrationCueSchema,
      },
      implementationNotes: {
        type: "array",
        minItems: 1,
        items: { type: "string" },
      },
    },
  };
  const npcLevelDialogueSchema = {
    type: "object",
    additionalProperties: false,
    required: ["levelNumber", "intro", "hint", "success", "failure"],
    properties: {
      levelNumber: { type: "integer", enum: LEVEL_NUMBER_VALUES },
      intro: narrationCueSchema,
      hint: narrationCueSchema,
      success: narrationCueSchema,
      failure: narrationCueSchema,
    },
  };
  const npcDialogueSchema = {
    type: "object",
    additionalProperties: false,
    required: ["roomIntro", "levels", "roomComplete"],
    properties: {
      roomIntro: narrationCueSchema,
      levels: {
        type: "array",
        minItems: minLevels,
        maxItems: maxLevels,
        items: npcLevelDialogueSchema,
      },
      roomComplete: narrationCueSchema,
    },
  };
  const levelLinkSchema = {
    type: "object",
    additionalProperties: false,
    required: [
      "fromLevelNumber",
      "toLevelNumber",
      "requiredElementId",
      "unlockCondition",
      "transitionDescription",
    ],
    properties: {
      fromLevelNumber: { type: "integer", enum: LEVEL_NUMBER_VALUES },
      toLevelNumber: { type: "integer", enum: LEVEL_NUMBER_VALUES },
      requiredElementId: { type: "string" },
      unlockCondition: { type: "string" },
      transitionDescription: { type: "string" },
    },
  };

  return {
    type: "object",
    additionalProperties: false,
    required: ["rooms"],
    properties: {
      rooms: {
        type: "array",
        minItems: roomCount,
        maxItems: roomCount,
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "roomId",
            "subject",
            "chapter",
            "topic",
            "theme",
            "storyIntro",
            "imagePrompt",
            "narrationScript",
            "narration",
            "npc",
            "levels",
            "roomMap",
            "levelLinks",
            "finalEscapeCondition",
          ],
          properties: {
            roomId: { type: "string" },
            subject: { type: "string" },
            chapter: { type: "string" },
            topic: { type: "string" },
            theme: { type: "string" },
            storyIntro: { type: "string" },
            imagePrompt: { type: "string" },
            narrationScript: { type: "string" },
            narration: roomNarrationSchema,
            npc: {
              type: "object",
              additionalProperties: false,
              required: [
                "name",
                "role",
                "description",
                "narrationScript",
                "avatarId",
                "avatarImagePath",
                "avatarAltText",
                "dialogue",
              ],
              properties: {
                name: { type: "string" },
                role: { type: "string" },
                description: { type: "string" },
                narrationScript: { type: "string" },
                avatarId: { type: "string" },
                avatarImagePath: { type: "string" },
                avatarAltText: { type: "string" },
                dialogue: npcDialogueSchema,
              },
            },
            finalEscapeCondition: { type: "string" },
            levels: {
              type: "array",
              minItems: minLevels,
              maxItems: maxLevels,
              items: levelSchema,
            },
            roomMap: {
              type: "object",
              additionalProperties: false,
              required: ["overview", "layout", "elements", "elementConnections", "implementationNotes"],
              properties: {
                overview: { type: "string" },
                layout: roomLayoutSchema,
                elements: {
                  type: "array",
                  minItems: 1,
                  items: roomElementSchema,
                },
                elementConnections: {
                  type: "array",
                  minItems: 1,
                  items: elementConnectionSchema,
                },
                implementationNotes: {
                  type: "array",
                  minItems: 1,
                  items: { type: "string" },
                },
              },
            },
            levelLinks: {
              type: "array",
              minItems: minLevels - 1,
              maxItems: maxLevels - 1,
              items: levelLinkSchema,
            },
          },
        },
      },
    },
  };
}

function extractKeywords(note: NotesBankItem): string[] {
  const words = `${note.topic} ${note.content}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 4 && !STOP_WORDS.has(word));

  return [...new Set(words)].slice(0, 8);
}

function extractKeywordsFromText(content: string): string[] {
  const words = content
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 4 && !STOP_WORDS.has(word));

  return [...new Set(words)].slice(0, 6);
}

function cleanSourceExcerpt(value: string, maxLength = 260): string {
  const cleaned = value
    .replace(/\[page\s*\d+\]/gi, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^\d+\s+(?=[A-Z])/g, "")
    .replace(/\s+\d+$/g, "")
    .trim();

  return truncateForPrompt(cleaned, maxLength);
}

function isLearningSentence(sentence: string): boolean {
  const cleaned = cleanSourceExcerpt(sentence);
  if (cleaned.length < 18 || !/[a-z]/i.test(cleaned)) {
    return false;
  }

  if (/^figure\s+\d+/i.test(cleaned) || /^appendix\b/i.test(cleaned) || /^[.\d\s]+[a-z]{1,3}\b/i.test(cleaned)) {
    return false;
  }

  if (/^(whether|fluctuations|calculation of uncertainties)\b/i.test(cleaned)) {
    return false;
  }

  const hasConceptVerb =
    /\b(is|are|was|were|defined|states|given|depends|results|causes|occurs|must|can|should|expressed|called|known|equals|conserved|proportional|increases|decreases|points|acts|indicate|describe|represents|measured|calculated|determined)\b/i.test(
      cleaned,
    ) || /=|∝/.test(cleaned);

  return hasConceptVerb && !NON_LEARNING_SENTENCE_PATTERNS.some((pattern) => pattern.test(cleaned));
}

function extractSentences(content: string): string[] {
  const sentences = content
    .replace(/\[page\s*\d+\]/gi, ". ")
    .replace(/[•–]/g, ". ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => cleanSourceExcerpt(sentence.replace(/[.!?]+$/g, "")))
    .filter(isLearningSentence);

  return sentences.length > 0 ? sentences : [cleanSourceExcerpt(content)].filter(Boolean);
}

function truncateForPrompt(value: string, maxLength = 110): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 3).trim()}...`;
}

function resolveQuestionDifficulty(
  noteDifficulty: NotesBankItem["difficulty"],
  levelNumber: number,
): Question["difficulty"] {
  if (noteDifficulty === "Easy" && levelNumber <= 2) {
    return "Easy";
  }

  if (noteDifficulty === "Hard" || noteDifficulty === "Mixed" || levelNumber >= 5) {
    return "Hard";
  }

  return "Medium";
}

function countWords(content: string): number {
  return content.trim().split(/\s+/).filter(Boolean).length;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toLevelNumber(value: number): LevelNumber {
  if (value < 1 || value > MAX_LEVELS_PER_ROOM) {
    throw new Error(`Level number ${value} is outside the supported 1-${MAX_LEVELS_PER_ROOM} range.`);
  }

  return value as LevelNumber;
}

function buildRoomLinks(rooms: GeneratedRoom[]): RoomLink[] {
  return rooms.slice(0, -1).map((room, index) => {
    const nextRoom = rooms[index + 1];

    return {
      fromRoomId: room.roomId,
      toRoomId: nextRoom.roomId,
      requiredRoomCompletion: room.finalEscapeCondition,
      transitionDescription: `Completing ${room.theme} opens the path to ${nextRoom.theme}, carrying the ${room.topic} rewards into the next ${nextRoom.topic} challenge.`,
    };
  });
}

function isSameTopic(room: GeneratedRoom, note: NotesBankItem): boolean {
  return (
    room.subject.toLowerCase() === note.subject.toLowerCase() &&
    room.chapter.toLowerCase() === note.chapter.toLowerCase() &&
    room.topic.toLowerCase() === note.topic.toLowerCase()
  );
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function readViteApiKey(): string | undefined {
  const meta = import.meta as ImportMeta & {
    env?: Record<string, string | undefined>;
  };

  return meta.env?.VITE_OPENAI_API_KEY;
}
