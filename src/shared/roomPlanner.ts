import type { GeneratedLevel, GeneratedQuestion, GeneratedRoom } from "./generatedRoom";

export type PlannedInteractionType =
  | "lock"
  | "dial"
  | "mix"
  | "classify"
  | "arrange"
  | "calibrate"
  | "inspect";

export type PlannedPuzzleRole = "obstacle" | "key" | "final";
export type PlannedUnlockMode = "direct" | "relay";
export type PlannedRoomDirection =
  | "front"
  | "left"
  | "right"
  | "back"
  | "center"
  | "ceiling"
  | "floor"
  | "corner";
export type PlannedDecorativeObjectKind =
  | "artifact"
  | "document"
  | "equipment"
  | "diagram"
  | "machine"
  | "furniture"
  | "specimen"
  | "formula";

export type PlannedQuestion = GeneratedQuestion & {
  id: string;
  prompt: string;
  acceptedAnswers: string[];
  originalPrompt?: string;
  displayPromptWasCleaned?: boolean;
};

export type PlannedObstacle = {
  id: string;
  question: PlannedQuestion;
  questions: PlannedQuestion[];
  objectType: string;
  interactionType: PlannedInteractionType;
  roomObjectLabel: string;
  clueText: string;
  rewardItem: string;
  puzzleRole: PlannedPuzzleRole;
  visualHint: string;
  sourceLevel?: number;
  sourceQuestionId?: string;
  chainStep: number;
  unlockMode: PlannedUnlockMode;
  nextClue: string;
  order: number;
  elementId?: string;
  elementType?: string;
  elementName?: string;
  elementDescription?: string;
  gameplayPurpose?: string;
  linkedElementIds?: string[];
  linkedQuestionIds?: string[];
  zoneId: string;
  zoneLabel: string;
  zoneDirection: PlannedRoomDirection;
  placementSurface: string;
  contentTags: string[];
};

export type PlannedRoomZone = {
  id: string;
  label: string;
  direction: PlannedRoomDirection;
  purpose: string;
  ambience: string;
};

export type PlannedDecorativeObject = {
  id: string;
  label: string;
  kind: PlannedDecorativeObjectKind;
  zoneId: string;
  detail: string;
};

export type PlannedRoom = {
  roomId: string;
  title: string;
  subject: string;
  chapter: string;
  topic: string;
  theme: string;
  storyIntro: string;
  roomStyle: string;
  aestheticPrompt: string;
  guideLabel: string;
  finalDoorLabel: string;
  keyItem: string;
  obstacles: PlannedObstacle[];
  finalObstacle: PlannedObstacle;
  allObstacles: PlannedObstacle[];
  isSequential: boolean;
  chainLength: number;
  environmentConcept: string;
  visualStyle: string;
  roomZones: PlannedRoomZone[];
  decorativeObjects: PlannedDecorativeObject[];
  puzzleChain: string[];
  finalClue: string;
  levelTheme: string;
  contentKeywords: string[];
};

type FlattenedQuestion = {
  question: GeneratedQuestion;
  level?: GeneratedLevel;
  levelNumber?: number;
  questionIndex: number;
};

type RoomMapElement = {
  id: string;
  name?: string;
  type?: string;
  levelNumber?: number | null;
  description?: string;
  gameplayPurpose?: string;
  relatedQuestionIds?: string[];
};

type LinkedLevelQuestionGroup = {
  level: GeneratedLevel;
  levelNumber: number;
  questions: GeneratedQuestion[];
  element?: RoomMapElement;
  linkedElementIds: string[];
};

type ContentInsights = {
  keywords: string[];
  formulas: string[];
  peoplePlaces: string[];
  processes: string[];
  objects: string[];
};

const MAX_ROOM_QUESTIONS = 8;
const MIN_ROOM_QUESTIONS = 5;
const PHYSICS_CHAIN_QUESTIONS = 6;

const physicsLocations = [
  "left magnetic rail console",
  "floating vector notebook near the observation window",
  "gyroscope module beside the central grid",
  "suspended lens and prism array",
  "circuit bay on the graphite wall",
  "airlock field terminal",
];

const physicsFallbackRewards = [
  "Vector Key",
  "Orbit Clue",
  "Magnetic Relay",
  "Gyroscope Pin",
  "Prism Code",
  "Airlock Clearance",
];

export function planGeneratedRoom(room: GeneratedRoom): PlannedRoom {
  const title = textOrFallback(
    room.title ?? room.name ?? room.topic ?? room.theme,
    "Generated Escape Room",
  );
  const subject = textOrFallback(room.subject, "General");
  const chapter = textOrFallback(room.chapter, "Unassigned");
  const topic = textOrFallback(room.topic ?? room.title ?? room.name, title);
  const theme = textOrFallback(room.theme, inferTheme(subject, topic, title));
  const roomStyle = textOrFallback(
    room.roomStyle,
    inferRoomStyle(subject, topic, theme, title),
  );
  const storyIntro = textOrFallback(
    room.storyIntro ?? room.intro ?? room.description,
    "Search the room, unlock the clues, and escape.",
  );
  const usePhysicsChain = isPhysicsRoom(room, subject, topic, roomStyle);
  const planArgs = {
    room,
    subject,
    topic,
    roomStyle,
    isPhysicsChain: usePhysicsChain,
  };
  const roomPlan = usePhysicsChain
    ? buildFallbackQuestionPlan(planArgs)
    : buildLinkedLevelPlan(planArgs) ?? buildFallbackQuestionPlan(planArgs);
  const { obstacles, finalObstacle, chainLength } = roomPlan;
  const keyItem =
    obstacles.find((obstacle) => obstacle.puzzleRole === "key")?.rewardItem ??
    finalObstacle.rewardItem ??
    "Final Access Key";
  const contentInsights = extractContentInsights(room, subject, topic, theme);
  const environmentConcept = inferEnvironmentConcept(
    subject,
    topic,
    roomStyle,
    contentInsights,
  );
  const visualStyle = inferVisualStyle(subject, roomStyle, environmentConcept, contentInsights);
  const roomZones = buildRoomZones(subject, roomStyle, environmentConcept, contentInsights);
  const decorativeObjects = buildDecorativeObjects(subject, roomZones, contentInsights);
  const zonedObstacles = obstacles.map((obstacle, index) =>
    assignObstacleZone(obstacle, index, roomZones, contentInsights),
  );
  const zonedFinalObstacle = assignObstacleZone(
    finalObstacle,
    zonedObstacles.length,
    roomZones,
    contentInsights,
  );
  const linkedChain = linkObstacleClues([...zonedObstacles, zonedFinalObstacle]);
  const plannedObstacles = linkedChain.slice(0, -1);
  const plannedFinalObstacle = linkedChain[linkedChain.length - 1] ?? zonedFinalObstacle;

  return {
    roomId: String(room.roomId ?? room.id ?? slugify(title)),
    title,
    subject,
    chapter,
    topic,
    theme,
    storyIntro,
    roomStyle,
    aestheticPrompt: textOrFallback(
      room.aestheticPrompt,
      inferAestheticPrompt(subject, topic, roomStyle),
    ),
    guideLabel: textOrFallback(room.npc?.name, inferGuideLabel(subject, roomStyle)),
    finalDoorLabel: inferFinalDoorLabel(subject, roomStyle),
    keyItem,
    obstacles: plannedObstacles,
    finalObstacle: plannedFinalObstacle,
    allObstacles: [...plannedObstacles, plannedFinalObstacle],
    isSequential: chainLength > 1,
    chainLength,
    environmentConcept,
    visualStyle,
    roomZones,
    decorativeObjects,
    puzzleChain: [...plannedObstacles, plannedFinalObstacle].map(
      (obstacle) => `${obstacle.roomObjectLabel} in ${obstacle.zoneLabel}`,
    ),
    finalClue: plannedFinalObstacle.clueText,
    levelTheme: inferLevelTheme(subject, topic, contentInsights),
    contentKeywords: contentInsights.keywords,
  };
}

function buildLinkedLevelPlan({
  room,
  subject,
  topic,
  roomStyle,
  isPhysicsChain,
}: {
  room: GeneratedRoom;
  subject: string;
  topic: string;
  roomStyle: string;
  isPhysicsChain: boolean;
}): { obstacles: PlannedObstacle[]; finalObstacle: PlannedObstacle; chainLength: number } | null {
  const levels = room.levels ?? [];

  if (levels.length === 0) {
    return null;
  }

  const elements = getRoomMapElements(room);
  const groups = levels
    .map((level, levelIndex): LinkedLevelQuestionGroup | null => {
      const levelNumber =
        typeof level.levelNumber === "number" ? level.levelNumber : levelIndex + 1;
      const questions = (level.questions ?? []).filter(
        (question) =>
          Boolean(getQuestionPrompt(question)) &&
          getAcceptedAnswers(question).length > 0,
      );

      if (questions.length === 0) {
        return null;
      }

      const linkedElementIds = toStringArrayFromUnknown(level.linkedElementIds);
      const element = findPuzzleElementForLevel({
        elements,
        linkedElementIds,
        levelNumber,
        questions,
      });

      return {
        level,
        levelNumber,
        questions: questionsForElement(questions, element),
        element,
        linkedElementIds,
      };
    })
    .filter((group): group is LinkedLevelQuestionGroup => Boolean(group));

  if (groups.length === 0) {
    return null;
  }

  const finalGroup = groups[groups.length - 1];
  const obstacleGroups = groups.slice(0, -1);
  const keyQuestionIndex = Math.max(0, obstacleGroups.length - 1);
  const obstacles = obstacleGroups.map((group, index) =>
    planObstacle({
      room,
      questions: group.questions,
      subject,
      topic,
      roomStyle,
      index,
      sourceLevel: group.levelNumber,
      sourceReward: rewardFromLevel(group.level),
      fallbackRole: index === keyQuestionIndex ? "key" : "obstacle",
      isFinal: false,
      isPhysicsChain,
      element: group.element,
      linkedElementIds: group.linkedElementIds,
    }),
  );
  const finalObstacle = planObstacle({
    room,
    questions: finalGroup.questions,
    subject,
    topic,
    roomStyle,
    index: obstacles.length,
    sourceLevel: finalGroup.levelNumber,
    sourceReward: rewardFromLevel(finalGroup.level),
    fallbackRole: "final",
    isFinal: true,
    isPhysicsChain,
    element: finalGroup.element,
    linkedElementIds: finalGroup.linkedElementIds,
  });

  return {
    obstacles,
    finalObstacle,
    chainLength: groups.reduce((total, group) => total + group.questions.length, 0),
  };
}

function buildFallbackQuestionPlan({
  room,
  subject,
  topic,
  roomStyle,
  isPhysicsChain,
}: {
  room: GeneratedRoom;
  subject: string;
  topic: string;
  roomStyle: string;
  isPhysicsChain: boolean;
}): { obstacles: PlannedObstacle[]; finalObstacle: PlannedObstacle; chainLength: number } {
  const flattenedQuestions = flattenQuestions(room);
  const selectedQuestions = isPhysicsChain
    ? selectPhysicsChainQuestions(flattenedQuestions, topic)
    : selectRoomQuestions(flattenedQuestions);
  const finalQuestion = selectedQuestions[selectedQuestions.length - 1];
  const obstacleQuestions = selectedQuestions.slice(0, -1);
  const keyQuestionIndex = Math.max(0, obstacleQuestions.length - 1);

  const obstacles = obstacleQuestions.map(({ question, level, levelNumber }, index) =>
    planObstacle({
      room,
      questions: [question],
      subject,
      topic,
      roomStyle,
      index,
      sourceLevel: levelNumber,
      sourceReward: rewardFromLevel(level),
      fallbackRole: index === keyQuestionIndex ? "key" : "obstacle",
      isFinal: false,
      isPhysicsChain,
    }),
  );
  const finalObstacle = planObstacle({
    room,
    questions: finalQuestion?.question ? [finalQuestion.question] : [],
    subject,
    topic,
    roomStyle,
    index: obstacles.length,
    sourceLevel: finalQuestion?.levelNumber,
    sourceReward: rewardFromLevel(finalQuestion?.level),
    fallbackRole: "final",
    isFinal: true,
    isPhysicsChain,
  });

  return {
    obstacles,
    finalObstacle,
    chainLength: selectedQuestions.length,
  };
}

function flattenQuestions(room: GeneratedRoom): FlattenedQuestion[] {
  const fromLevels = (room.levels ?? []).flatMap((level, levelIndex) => {
    const levelNumber =
      typeof level.levelNumber === "number" ? level.levelNumber : levelIndex + 1;

    return (level.questions ?? []).map((question, questionIndex) => ({
      question,
      level,
      levelNumber,
      questionIndex,
    }));
  });

  const looseQuestions = Array.isArray(room.questions)
    ? (room.questions as GeneratedQuestion[]).map((question, questionIndex) => ({
        question,
        level: undefined,
        levelNumber: undefined,
        questionIndex,
      }))
    : [];

  return [...fromLevels, ...looseQuestions].filter(({ question }) =>
    Boolean(getQuestionPrompt(question)),
  );
}

function selectRoomQuestions(questions: FlattenedQuestion[]): FlattenedQuestion[] {
  if (questions.length === 0) {
    return [fallbackQuestion()];
  }

  const explicitFinal = questions.find(({ question }) => question.puzzleRole === "final");
  const roomQuestions = questions
    .filter(({ question }) => question !== explicitFinal?.question)
    .slice(0, MAX_ROOM_QUESTIONS - (explicitFinal ? 1 : 0));
  const selected = explicitFinal
    ? [...roomQuestions, explicitFinal]
    : questions.slice(0, MAX_ROOM_QUESTIONS);

  return selected.slice(0, Math.max(MIN_ROOM_QUESTIONS, Math.min(selected.length, MAX_ROOM_QUESTIONS)));
}

function selectPhysicsChainQuestions(
  questions: FlattenedQuestion[],
  topic: string,
): FlattenedQuestion[] {
  const answerableQuestions = questions.filter(
    ({ question }) => getAcceptedAnswers(question).length > 0,
  );

  if (answerableQuestions.length === 0) {
    return selectRoomQuestions(questions).slice(0, PHYSICS_CHAIN_QUESTIONS);
  }

  const groupedByLevel = new Map<string, FlattenedQuestion[]>();
  const levelOrder: string[] = [];

  for (const item of answerableQuestions) {
    const key = String(item.levelNumber ?? `loose-${item.questionIndex}`);

    if (!groupedByLevel.has(key)) {
      groupedByLevel.set(key, []);
      levelOrder.push(key);
    }

    groupedByLevel.get(key)?.push(item);
  }

  const selected: FlattenedQuestion[] = [];
  const selectedIds = new Set<string>();

  for (const levelKey of levelOrder) {
    const candidates = groupedByLevel.get(levelKey) ?? [];
    const best = candidates
      .slice()
      .sort((a, b) => questionQualityScore(b.question, topic) - questionQualityScore(a.question, topic))[0];

    if (best && questionQualityScore(best.question, topic) > -15) {
      selected.push(best);
      selectedIds.add(questionSignature(best));
    }

    if (selected.length >= PHYSICS_CHAIN_QUESTIONS) {
      break;
    }
  }

  if (selected.length < PHYSICS_CHAIN_QUESTIONS) {
    const fillers = answerableQuestions
      .filter((item) => !selectedIds.has(questionSignature(item)))
      .slice()
      .sort((a, b) => questionQualityScore(b.question, topic) - questionQualityScore(a.question, topic));

    for (const filler of fillers) {
      selected.push(filler);

      if (selected.length >= PHYSICS_CHAIN_QUESTIONS) {
        break;
      }
    }
  }

  return selected.length > 0
    ? selected.slice(0, PHYSICS_CHAIN_QUESTIONS)
    : [fallbackQuestion()];
}

function fallbackQuestion(): FlattenedQuestion {
  return {
    question: {
      id: "fallback-question",
      prompt: "What is the key idea from this topic?",
      acceptedAnswers: ["concept"],
      hint: "Use the most important idea from your notes.",
      explanation: "This fallback keeps the room playable when a file has no questions.",
    },
    level: undefined,
    levelNumber: undefined,
    questionIndex: 0,
  };
}

function getRoomMapElements(room: GeneratedRoom): RoomMapElement[] {
  const roomMap = toRecord(room.roomMap);
  const elements = Array.isArray(roomMap?.elements) ? roomMap.elements : [];

  return elements.flatMap((element) => {
    const record = toRecord(element);
    const id = textValue(record?.id);

    if (!record || !id) {
      return [];
    }

    return [
      {
        id,
        name: textValue(record.name),
        type: textValue(record.type),
        levelNumber:
          typeof record.levelNumber === "number"
            ? record.levelNumber
            : record.levelNumber === null
              ? null
              : undefined,
        description: textValue(record.description),
        gameplayPurpose: textValue(record.gameplayPurpose),
        relatedQuestionIds: toStringArrayFromUnknown(record.relatedQuestionIds),
      },
    ];
  });
}

function findPuzzleElementForLevel({
  elements,
  linkedElementIds,
  levelNumber,
  questions,
}: {
  elements: RoomMapElement[];
  linkedElementIds: string[];
  levelNumber: number;
  questions: GeneratedQuestion[];
}) {
  const linkedElements = linkedElementIds
    .map((elementId) => elements.find((element) => element.id === elementId))
    .filter((element): element is RoomMapElement => Boolean(element));
  const relatedElementIds = new Set(
    questions
      .map((question) => textValue(question.relatedElementId))
      .filter((elementId): elementId is string => Boolean(elementId)),
  );

  return (
    linkedElements.find((element) => relatedElementIds.has(element.id)) ??
    linkedElements.find((element) => isMainPuzzleElement(element)) ??
    linkedElements.find((element) => isPuzzleElement(element)) ??
    elements.find(
      (element) =>
        element.levelNumber === levelNumber &&
        (relatedElementIds.has(element.id) || isMainPuzzleElement(element)),
    ) ??
    elements.find((element) => relatedElementIds.has(element.id)) ??
    linkedElements[0]
  );
}

function questionsForElement(
  questions: GeneratedQuestion[],
  element?: RoomMapElement,
): GeneratedQuestion[] {
  if (!element) {
    return questions;
  }

  const relatedQuestionIds = new Set(element.relatedQuestionIds ?? []);
  const linkedQuestions = questions.filter((question) => {
    const questionId = textValue(question.id);
    const relatedElementId = textValue(question.relatedElementId);

    return (
      relatedElementId === element.id ||
      (questionId ? relatedQuestionIds.has(questionId) : false)
    );
  });

  return linkedQuestions.length > 0 ? linkedQuestions : questions;
}

function isPuzzleElement(element: RoomMapElement) {
  const type = element.type?.toLocaleLowerCase() ?? "";
  const name = element.name?.toLocaleLowerCase() ?? "";

  return (
    type.includes("puzzle") ||
    type.includes("lock") ||
    name.includes("puzzle") ||
    name.includes("lock") ||
    (element.relatedQuestionIds?.length ?? 0) > 0
  );
}

function isMainPuzzleElement(element: RoomMapElement) {
  const type = element.type?.toLocaleLowerCase() ?? "";
  const name = element.name?.toLocaleLowerCase() ?? "";

  return type.includes("puzzle") || name.includes("puzzle");
}

function questionQualityScore(question: GeneratedQuestion, topic: string): number {
  const prompt = getQuestionPrompt(question) ?? "";
  const normalizedPrompt = prompt.toLocaleLowerCase();
  const sourceExcerpt = textValue(question.sourceExcerpt);
  const normalizedExcerpt = sourceExcerpt?.toLocaleLowerCase() ?? "";
  const answers = getAcceptedAnswers(question);
  let score = 0;

  score += Math.min(answers.length, 6) * 3;
  score += sourceExcerpt && sourceExcerpt.length > 12 ? 8 : 0;

  if (normalizedPrompt.includes("level") && normalizedPrompt.includes("clue scan")) {
    score += 5;
  }
  if (includesAny(normalizedPrompt, ["force", "pressure", "wave", "frequency", "diffraction", "interference", "unit", "damping", "oscillation", "voltage", "current", "circuit"])) {
    score += 6;
  }
  if (includesAny(normalizedExcerpt, ["force", "pressure", "wave", "frequency", "diffraction", "interference", "unit", "damping", "oscillation", "voltage", "current", "circuit"])) {
    score += 5;
  }
  if (answers.length === 1 && normalizeText(answers[0]) === normalizeText(topic)) {
    score -= 28;
  }
  if (includesAny(normalizedPrompt, [
    "which topic controls this room",
    "which chapter should the player open",
    "name one key term the level should turn into",
    "final escape objective",
  ])) {
    score -= 32;
  }
  if (answers.some((answer) => normalizeText(answer) === "h2 physics notes")) {
    score -= 18;
  }
  if (isBrokenSourceFragment(prompt) || isBrokenSourceFragment(sourceExcerpt ?? "")) {
    score -= 65;
  }

  return score;
}

function planObstacle({
  room,
  question,
  questions,
  subject,
  topic,
  roomStyle,
  index,
  sourceLevel,
  sourceReward,
  fallbackRole,
  isFinal,
  isPhysicsChain,
  element,
  linkedElementIds,
}: {
  room: GeneratedRoom;
  question?: GeneratedQuestion;
  questions?: GeneratedQuestion[];
  subject: string;
  topic: string;
  roomStyle: string;
  index: number;
  sourceLevel?: number;
  sourceReward?: string;
  fallbackRole: PlannedPuzzleRole;
  isFinal: boolean;
  isPhysicsChain: boolean;
  element?: RoomMapElement;
  linkedElementIds?: string[];
}): PlannedObstacle {
  const sourceQuestions = questions ?? (question ? [question] : []);
  const firstQuestion = sourceQuestions[0];
  const plannedQuestions = normalizeQuestions(sourceQuestions, index, topic);
  const plannedQuestion = plannedQuestions[0];
  const questionText = plannedQuestions.map((planned) => planned.prompt).join(" ");
  const linkedElement = element ?? (isPhysicsChain
    ? findRoomMapElement(room, firstQuestion?.relatedElementId)
    : undefined);
  const haystack = [
    subject,
    topic,
    room.theme,
    roomStyle,
    linkedElement?.name,
    linkedElement?.type,
    linkedElement?.description,
    questionText,
  ].join(" ").toLocaleLowerCase();
  const interactionType = normalizeInteractionType(
    firstQuestion?.interactionType,
    inferInteractionType(haystack, isFinal),
  );
  const objectType = textOrFallback(
    firstQuestion?.objectType ?? linkedElement?.name ?? linkedElement?.type,
    isPhysicsChain
      ? inferPhysicsObjectType(haystack, index, isFinal)
      : inferObjectType(haystack, interactionType, isFinal),
  );
  const puzzleRole = normalizePuzzleRole(firstQuestion?.puzzleRole, fallbackRole);
  const rewardItem = textOrFallback(
    firstQuestion?.rewardItem ?? sourceReward,
    isPhysicsChain
      ? physicsFallbackRewards[index % physicsFallbackRewards.length]
      : inferRewardItem(haystack, objectType, puzzleRole, index),
  );
  const unlockMode: PlannedUnlockMode =
    isPhysicsChain && index % 2 === 1 && !isFinal ? "relay" : "direct";
  const chainStep = index + 1;
  const objectIdBase =
    linkedElement?.id ??
    firstQuestion?.id ??
    `${puzzleRole}-${slugify(objectType)}`;

  return {
    id: `${chainStep}-${objectIdBase}`,
    question: plannedQuestion,
    questions: plannedQuestions,
    objectType,
    interactionType,
    roomObjectLabel: textOrFallback(
      firstQuestion?.roomObjectLabel ?? linkedElement?.name,
      isPhysicsChain
        ? inferPhysicsObjectLabel(objectType, puzzleRole, unlockMode, chainStep)
        : inferObjectLabel(objectType, interactionType, puzzleRole, index),
    ),
    clueText: textOrFallback(
      firstQuestion?.clueText ?? linkedElement?.description ?? linkedElement?.gameplayPurpose,
      isPhysicsChain
        ? inferPhysicsClueText(objectType, puzzleRole, unlockMode, rewardItem, chainStep)
        : inferClueText(objectType, interactionType, puzzleRole, rewardItem),
    ),
    rewardItem,
    puzzleRole,
    visualHint: textOrFallback(
      firstQuestion?.visualHint ?? linkedElement?.gameplayPurpose,
      isPhysicsChain
        ? inferPhysicsVisualHint(objectType, puzzleRole)
        : inferVisualHint(objectType, interactionType, roomStyle),
    ),
    sourceLevel,
    sourceQuestionId: firstQuestion?.id,
    chainStep,
    unlockMode,
    nextClue: isPhysicsChain
      ? inferPhysicsNextClue(index, rewardItem, puzzleRole)
      : `Collected ${rewardItem}. Search the room for the next active object.`,
    order: index,
    elementId: linkedElement?.id,
    elementType: linkedElement?.type,
    elementName: linkedElement?.name,
    elementDescription: linkedElement?.description,
    gameplayPurpose: linkedElement?.gameplayPurpose,
    linkedElementIds,
    linkedQuestionIds: sourceQuestions
      .map((sourceQuestion) => textValue(sourceQuestion.id))
      .filter((questionId): questionId is string => Boolean(questionId)),
    zoneId: "unplaced",
    zoneLabel: "Room Zone",
    zoneDirection: "center",
    placementSurface: "central table",
    contentTags: [],
  };
}

function normalizeQuestions(
  questions: GeneratedQuestion[],
  index: number,
  topic: string,
): PlannedQuestion[] {
  const sourceQuestions =
    questions.length > 0
      ? questions
      : [
          {
            id: "fallback-question",
            prompt: "What clue completes this lock?",
            acceptedAnswers: ["concept"],
            hint: "Use the most important idea from your notes.",
            explanation: "This fallback keeps the room playable when a file has no questions.",
          },
        ];

  return sourceQuestions.map((sourceQuestion, questionIndex) =>
    normalizeQuestion(sourceQuestion, index, topic, questionIndex),
  );
}

function normalizeQuestion(
  question: GeneratedQuestion | undefined,
  index: number,
  topic: string,
  questionIndex = 0,
): PlannedQuestion {
  const rawPrompt = textOrFallback(
    getQuestionPrompt(question),
    "What clue completes this lock?",
  );
  const promptResult = cleanQuestionPrompt(rawPrompt, question, topic);
  const acceptedAnswers = uniqueStrings(getAcceptedAnswers(question));

  return {
    ...question,
    id: String(
      question?.id
        ? question.id
        : `question-${index + 1}-${questionIndex + 1}`,
    ),
    originalPrompt: rawPrompt,
    prompt: promptResult.prompt,
    displayPromptWasCleaned: promptResult.cleaned,
    acceptedAnswers,
  };
}

function cleanQuestionPrompt(
  rawPrompt: string,
  question: GeneratedQuestion | undefined,
  topic: string,
): { prompt: string; cleaned: boolean } {
  const sourceExcerpt = textValue(question?.sourceExcerpt);
  const normalizedPrompt = rawPrompt.toLocaleLowerCase();

  if (
    sourceExcerpt &&
    normalizedPrompt.includes("clue scan") &&
    normalizedPrompt.includes("should appear in the puzzle solution")
  ) {
    return {
      prompt: `Study this physics clue: "${shorten(sourceExcerpt, 190)}" Name one key physics term or concept from it.`,
      cleaned: true,
    };
  }

  if (sourceExcerpt && normalizedPrompt.includes("in one phrase, what should the player learn")) {
    return {
      prompt: `Use this clue to identify the physics idea needed next: "${shorten(sourceExcerpt, 190)}"`,
      cleaned: true,
    };
  }

  if (normalizedPrompt.includes("which topic controls this room")) {
    return {
      prompt: `Which physics topic is this room testing?`,
      cleaned: true,
    };
  }

  if (isBrokenSourceFragment(rawPrompt) || isBrokenSourceFragment(sourceExcerpt ?? "")) {
    return {
      prompt: `Use the ${topic} clue to name one relevant physics concept.`,
      cleaned: true,
    };
  }

  return {
    prompt: rawPrompt,
    cleaned: false,
  };
}

function rewardFromLevel(level?: GeneratedLevel) {
  return textValue(level?.rewardItem ?? level?.reward);
}

function findRoomMapElement(room: GeneratedRoom, elementId?: unknown) {
  const id = textValue(elementId);

  if (!id) {
    return undefined;
  }

  return getRoomMapElements(room).find((element) => element.id === id);
}

function isPhysicsRoom(
  room: GeneratedRoom,
  subject: string,
  topic: string,
  roomStyle: string,
) {
  const haystack = [
    room.roomId,
    room.id,
    room.theme,
    room.title,
    room.name,
    subject,
    topic,
    roomStyle,
  ]
    .map((value) => textValue(value)?.toLocaleLowerCase())
    .filter(Boolean)
    .join(" ");

  return includesAny(haystack, ["physics", "antigravity", "space", "orbit"]);
}

function inferInteractionType(haystack: string, isFinal: boolean): PlannedInteractionType {
  if (isFinal) {
    return "lock";
  }
  if (includesAny(haystack, ["equation", "solve", "number", "ratio", "gradient", "probability", "digit", "code"])) {
    return "dial";
  }
  if (includesAny(haystack, ["reaction", "acid", "alkali", "ion", "compound", "chemical", "reagent", "solution"])) {
    return "mix";
  }
  if (includesAny(haystack, ["classify", "species", "cell", "ecosystem", "food chain", "producer", "biodiversity", "organism"])) {
    return "classify";
  }
  if (includesAny(haystack, ["timeline", "chronology", "source", "archive", "history", "cause", "consequence", "evidence"])) {
    return "arrange";
  }
  if (includesAny(haystack, ["force", "mass", "acceleration", "gravity", "current", "voltage", "circuit", "wave", "lens", "energy", "physics"])) {
    return "calibrate";
  }

  return "inspect";
}

function inferObjectType(
  haystack: string,
  interactionType: PlannedInteractionType,
  isFinal: boolean,
): string {
  if (isFinal) {
    return "final escape door";
  }
  if (includesAny(haystack, ["current", "voltage", "resistance", "circuit", "electric"])) {
    return "circuit board";
  }
  if (includesAny(haystack, ["gravity", "orbit", "mass", "weight", "force", "acceleration"])) {
    return "antigravity core";
  }
  if (includesAny(haystack, ["wave", "light", "lens", "mirror", "reflection", "refraction"])) {
    return "optical lens array";
  }
  if (interactionType === "dial") {
    return "number lock";
  }
  if (interactionType === "mix") {
    return "reagent station";
  }
  if (interactionType === "arrange") {
    return "archive timeline board";
  }
  if (interactionType === "classify") {
    return "specimen tray";
  }
  if (interactionType === "calibrate") {
    return "calibration panel";
  }

  return "locked clue object";
}

function inferPhysicsObjectType(haystack: string, index: number, isFinal: boolean) {
  if (isFinal) {
    return "airlock field terminal";
  }
  if (includesAny(haystack, ["current", "voltage", "resistance", "circuit", "electric"])) {
    return "circuit bay";
  }
  if (includesAny(haystack, ["wave", "frequency", "diffraction", "interference", "lens", "prism"])) {
    return "lens prism array";
  }
  if (includesAny(haystack, ["force", "pressure", "upthrust", "equilibrium"])) {
    return "magnetic force console";
  }

  return [
    "floating vector notebook",
    "magnetic rail console",
    "gyroscope module",
    "suspended spring rig",
    "holographic measurement grid",
  ][index % 5];
}

function inferObjectLabel(
  objectType: string,
  interactionType: PlannedInteractionType,
  puzzleRole: PlannedPuzzleRole,
  index: number,
) {
  if (puzzleRole === "final") {
    return "Final Door";
  }
  if (puzzleRole === "key") {
    return `Key ${titleCase(objectType)}`;
  }

  const verbByType: Record<PlannedInteractionType, string> = {
    arrange: "Arrange",
    calibrate: "Calibrate",
    classify: "Classify",
    dial: "Unlock",
    inspect: "Inspect",
    lock: "Unlock",
    mix: "Mix",
  };

  return `${verbByType[interactionType]} ${titleCase(objectType)} ${index + 1}`;
}

function inferPhysicsObjectLabel(
  objectType: string,
  puzzleRole: PlannedPuzzleRole,
  unlockMode: PlannedUnlockMode,
  chainStep: number,
) {
  if (puzzleRole === "final") {
    return "Final Airlock Question";
  }

  const prefix = unlockMode === "relay" ? "Relay Lock" : "Hidden Question";

  return `${prefix} ${chainStep}: ${titleCase(objectType)}`;
}

function inferClueText(
  objectType: string,
  interactionType: PlannedInteractionType,
  puzzleRole: PlannedPuzzleRole,
  rewardItem: string,
) {
  if (puzzleRole === "final") {
    return "The final mechanism accepts one last answer before the exit opens.";
  }
  if (puzzleRole === "key") {
    return `This ${objectType} is guarding ${rewardItem}. Solve it to make the final door respond.`;
  }

  const actionText: Record<PlannedInteractionType, string> = {
    arrange: "The pieces are out of order.",
    calibrate: "The readings are unstable.",
    classify: "The samples are waiting to be sorted.",
    dial: "The dial refuses to turn without the right answer.",
    inspect: "Something useful is hidden inside.",
    lock: "The lock needs a precise answer.",
    mix: "The apparatus needs the correct concept before it releases a clue.",
  };

  return `${actionText[interactionType]} Solve the question to recover ${rewardItem}.`;
}

function inferPhysicsClueText(
  objectType: string,
  puzzleRole: PlannedPuzzleRole,
  unlockMode: PlannedUnlockMode,
  rewardItem: string,
  chainStep: number,
) {
  if (puzzleRole === "final") {
    return "The airlock field is almost stable. One final physics answer will open the room.";
  }

  if (unlockMode === "relay") {
    return `A relay lock accepts the previous clue and projects question ${chainStep}. Solve it to recover ${rewardItem}.`;
  }

  return `A low-gravity ${objectType} has drifted into range. Solve question ${chainStep} to recover ${rewardItem}.`;
}

function inferRewardItem(
  haystack: string,
  objectType: string,
  puzzleRole: PlannedPuzzleRole,
  index: number,
) {
  if (puzzleRole === "final") {
    return "Escape Confirmation";
  }
  if (puzzleRole === "key") {
    return "Final Access Key";
  }
  if (haystack.includes("physics") || haystack.includes("gravity") || haystack.includes("space")) {
    return physicsFallbackRewards[index % physicsFallbackRewards.length];
  }

  return `${titleCase(objectType)} Clue`;
}

function inferVisualHint(
  objectType: string,
  interactionType: PlannedInteractionType,
  roomStyle: string,
) {
  if (roomStyle.includes("antigravity") || roomStyle.includes("space")) {
    return `A floating ${objectType} pulses when your suit visor catches it.`;
  }
  if (interactionType === "mix") {
    return `Colored glass around the ${objectType} vibrates softly.`;
  }
  if (interactionType === "arrange") {
    return `Edges of the ${objectType} flash like misplaced evidence.`;
  }

  return `The ${objectType} gives off a faint signal when you focus on it.`;
}

function inferPhysicsVisualHint(objectType: string, puzzleRole: PlannedPuzzleRole) {
  if (puzzleRole === "final") {
    return "The airlock diagram flickers between locked red and stable cyan.";
  }

  return `A subtle cyan outline traces the ${objectType} as it drifts in low gravity.`;
}

function inferPhysicsNextClue(
  index: number,
  rewardItem: string,
  puzzleRole: PlannedPuzzleRole,
) {
  if (puzzleRole === "final") {
    return `${rewardItem} stabilizes the gravity field. The room exit is open.`;
  }

  const nextLocation = physicsLocations[(index + 1) % physicsLocations.length];
  const verb = index % 2 === 0 ? "points toward" : "unlocks a relay near";

  return `${rewardItem} ${verb} the ${nextLocation}. Look for the next cyan signal.`;
}

function extractContentInsights(
  room: GeneratedRoom,
  subject: string,
  topic: string,
  theme: string,
): ContentInsights {
  const questions = flattenQuestions(room).map(({ question }) => question);
  const roomMapElements = getRoomMapElements(room);
  const roomMap = toRecord(room.roomMap);
  const text = [
    subject,
    topic,
    theme,
    room.title,
    room.name,
    room.description,
    room.storyIntro,
    room.aestheticPrompt,
    roomMap?.overview,
    roomMap?.layout,
    roomMap?.implementationNotes,
    ...roomMapElements.flatMap((element) => [
      element.name,
      element.type,
      element.description,
      element.gameplayPurpose,
    ]),
    ...questions.flatMap((question) => [
      getQuestionPrompt(question),
      textValue(question.sourceExcerpt),
      textValue(question.learningObjective),
      textValue(question.objectType),
      textValue(question.roomObjectLabel),
      textValue(question.clueText),
      ...getAcceptedAnswers(question),
    ]),
  ]
    .map((value) => textValue(value))
    .filter((value): value is string => Boolean(value))
    .join(" ");

  return {
    keywords: extractKeywords(text, subject, topic),
    formulas: extractFormulas(text),
    peoplePlaces: extractPeoplePlaces(text),
    processes: extractProcesses(text, subject),
    objects: extractContentObjects(text, subject, roomMapElements),
  };
}

function inferEnvironmentConcept(
  subject: string,
  topic: string,
  roomStyle: string,
  insights: ContentInsights,
) {
  const haystack = `${subject} ${topic} ${roomStyle} ${insights.keywords.join(" ")} ${insights.processes.join(" ")}`.toLocaleLowerCase();

  if (includesAny(haystack, ["roman", "senate", "caesar", "empire", "republic"])) {
    return "ancient Roman archive with a senate evidence table and forum-map alcoves";
  }
  if (includesAny(haystack, ["war", "battle", "treaty", "revolution", "colony"])) {
    return "historical war-room archive with campaign maps, source drawers, and coded dispatches";
  }
  if (includesAny(haystack, ["optics", "lens", "diffraction", "interference", "wave", "light"])) {
    return "orbital optics chamber with prism benches, wave tanks, and star-window calibration rigs";
  }
  if (includesAny(haystack, ["circuit", "current", "voltage", "electric", "field"])) {
    return "electromagnetic research module with circuit bays, field coils, and floating control panels";
  }
  if (includesAny(haystack, ["force", "motion", "momentum", "acceleration", "mechanics"])) {
    return "anti-gravity mechanics workshop with rails, pulleys, gyroscopes, and force-diagram walls";
  }
  if (includesAny(haystack, ["acid", "base", "titration", "ph", "alkali"])) {
    return "titration teaching lab with burette benches, pH stations, and reagent safety cabinets";
  }
  if (includesAny(haystack, ["organic", "bond", "molecule", "compound", "reaction"])) {
    return "molecular synthesis lab with glassware islands, model racks, and reaction hoods";
  }
  if (includesAny(haystack, ["geometry", "vector", "graph", "coordinate"])) {
    return "geometric proof vault with rotating grid walls, vector rails, and cipher plinths";
  }
  if (includesAny(haystack, ["probability", "statistics", "distribution"])) {
    return "probability control room with chance tables, data displays, and locked sample drawers";
  }
  if (includesAny(haystack, ["cell", "dna", "gene", "enzyme", "protein"])) {
    return "bio-research greenhouse with specimen pods, microscopy benches, and gene-sequence panels";
  }

  if (roomStyle === "chemistry-lab") {
    return "modern teaching lab built around the uploaded experiment notes";
  }
  if (roomStyle === "history-archive") {
    return "source-analysis archive shaped around the uploaded historical evidence";
  }
  if (roomStyle === "math-vault") {
    return "mathematical lock vault shaped around the uploaded problem types";
  }
  if (roomStyle === "antigravity-space-lab") {
    return "anti-gravity physics station shaped around the uploaded formulas and experiments";
  }

  return `${subject} exploration room built around ${topic}`;
}

function inferVisualStyle(
  subject: string,
  roomStyle: string,
  environmentConcept: string,
  insights: ContentInsights,
) {
  const importantDetails = [
    ...insights.objects.slice(0, 4),
    ...insights.formulas.slice(0, 2),
    ...insights.peoplePlaces.slice(0, 2),
  ];
  const detailText = importantDetails.length > 0
    ? ` Visible details include ${importantDetails.join(", ")}.`
    : "";

  if (roomStyle === "antigravity-space-lab") {
    return `Cool, clean 360-degree space-station scene: ${environmentConcept}, dark glass, cyan/violet guide lights, floating equipment, glowing grids, and readable holographic diagrams.${detailText}`;
  }
  if (roomStyle === "chemistry-lab") {
    return `Bright 360-degree practical lab: ${environmentConcept}, steel benches, fume hoods, reagent shelves, labels, glassware, and soft clinical lighting.${detailText}`;
  }
  if (roomStyle === "history-archive") {
    return `Warm 360-degree archive: ${environmentConcept}, shelves, maps, inscriptions, evidence lamps, artifact cases, and parchment labels.${detailText}`;
  }

  return `360-degree ${subject} environment: ${environmentConcept}, with subject-specific props, varied walls, corner stations, and readable clue lighting.${detailText}`;
}

function buildRoomZones(
  subject: string,
  roomStyle: string,
  environmentConcept: string,
  insights: ContentInsights,
): PlannedRoomZone[] {
  const subjectLower = subject.toLocaleLowerCase();
  const primaryObject = insights.objects[0] ?? "main evidence";
  const secondaryObject = insights.objects[1] ?? "reference display";
  const conceptLabel = titleCase(environmentConcept.split(" with ")[0]);

  if (roomStyle === "antigravity-space-lab") {
    return [
      { id: "front-command", label: "Forward Command Window", direction: "front", purpose: "orbital briefing and first signal", ambience: "dark glass, star view, cyan instrument light" },
      { id: "left-rail", label: "Left Magnetic Rail", direction: "left", purpose: `experiments around ${primaryObject}`, ambience: "floating tools and blue rail lights" },
      { id: "right-bay", label: "Right Experiment Bay", direction: "right", purpose: `calibrates ${secondaryObject}`, ambience: "graphite wall panels and violet warning LEDs" },
      { id: "rear-airlock", label: "Rear Airlock Wall", direction: "back", purpose: "final transfer route", ambience: "sealed white hatch and field indicators" },
      { id: "central-grid", label: "Central Measurement Grid", direction: "center", purpose: "hands-on clue table", ambience: "glowing floor grid and suspended notebooks" },
      { id: "ceiling-rig", label: "Ceiling Gravity Rig", direction: "ceiling", purpose: "reveals overhead mechanics", ambience: "stabilizer rings and soft cyan shadows" },
      { id: "floor-field", label: "Floor Field Array", direction: "floor", purpose: "low-gravity alignment clues", ambience: "thin grid lines and magnetic anchor lights" },
      { id: "corner-observation", label: "Corner Observation Nook", direction: "corner", purpose: "secondary evidence and hidden relay", ambience: "small porthole and floating cables" },
    ];
  }

  if (roomStyle === "chemistry-lab" || subjectLower.includes("chem")) {
    return [
      { id: "front-hood", label: "Front Fume Hood", direction: "front", purpose: "reaction clue station", ambience: "white tile, warning labels, glass sash" },
      { id: "left-reagents", label: "Left Reagent Wall", direction: "left", purpose: `storage for ${primaryObject}`, ambience: "colored bottles and safety tags" },
      { id: "right-instruments", label: "Right Instrument Bench", direction: "right", purpose: `measures ${secondaryObject}`, ambience: "meters, probes, and cool lab lighting" },
      { id: "back-safety", label: "Back Safety Door", direction: "back", purpose: "final lock route", ambience: "eye-wash signs and steel cabinet doors" },
      { id: "central-bench", label: "Central Lab Bench", direction: "center", purpose: "notebook and model clues", ambience: "glassware island and stainless surface" },
      { id: "ceiling-vent", label: "Ceiling Extraction Rail", direction: "ceiling", purpose: "overhead warning clue", ambience: "vent shadows and strip lights" },
      { id: "floor-spill-grid", label: "Floor Spill Grid", direction: "floor", purpose: "safety-symbol clue", ambience: "subtle hazard grid and drain lines" },
      { id: "corner-cabinet", label: "Corner Locked Cabinet", direction: "corner", purpose: "hidden reagent reward", ambience: "yellow label and frosted glass" },
    ];
  }

  if (roomStyle === "history-archive" || subjectLower.includes("history")) {
    return [
      { id: "front-map", label: "Front Map Wall", direction: "front", purpose: "overview clue", ambience: "large annotated map and brass lamp" },
      { id: "left-scrolls", label: "Left Scroll Shelves", direction: "left", purpose: `source clues about ${primaryObject}`, ambience: "rolled documents and worn wood" },
      { id: "right-artifacts", label: "Right Artifact Cases", direction: "right", purpose: `object evidence around ${secondaryObject}`, ambience: "glass cases and amber spotlights" },
      { id: "back-archive-door", label: "Back Archive Door", direction: "back", purpose: "final source lock", ambience: "heavy archive door and coded plaque" },
      { id: "central-table", label: "Central Evidence Table", direction: "center", purpose: "compare sources and chronology", ambience: "papers, seals, and pinned thread" },
      { id: "ceiling-lamp", label: "Ceiling Reading Lamps", direction: "ceiling", purpose: "hidden date marker", ambience: "warm pools of light" },
      { id: "floor-mosaic", label: "Floor Timeline Mosaic", direction: "floor", purpose: "chronology clue", ambience: "stone tiles and faded dates" },
      { id: "corner-bust", label: "Corner Inscription Niche", direction: "corner", purpose: "people and place clue", ambience: "statue base and carved text" },
    ];
  }

  return [
    { id: "front-board", label: `${conceptLabel} Front Board`, direction: "front", purpose: "intro clue", ambience: "lit board with the core topic" },
    { id: "left-shelf", label: "Left Reference Shelf", direction: "left", purpose: `objects tied to ${primaryObject}`, ambience: "shelves, labels, and side lighting" },
    { id: "right-station", label: "Right Tool Station", direction: "right", purpose: `tools for ${secondaryObject}`, ambience: "instrument lights and wall diagrams" },
    { id: "back-exit", label: "Back Exit Wall", direction: "back", purpose: "final lock", ambience: "large door and status lamps" },
    { id: "central-worktable", label: "Central Worktable", direction: "center", purpose: "hands-on puzzle surface", ambience: "open table and movable clue pieces" },
    { id: "ceiling-detail", label: "Ceiling Mechanism", direction: "ceiling", purpose: "overhead clue", ambience: "thin light tracks and hanging parts" },
    { id: "floor-detail", label: "Floor Marker Grid", direction: "floor", purpose: "low clue marker", ambience: "subtle floor markings" },
    { id: "corner-cache", label: "Corner Cache", direction: "corner", purpose: "hidden reward object", ambience: "shadowed cabinet and small glow" },
  ];
}

function buildDecorativeObjects(
  subject: string,
  zones: PlannedRoomZone[],
  insights: ContentInsights,
): PlannedDecorativeObject[] {
  const subjectObjects = subjectDecorativeDefaults(subject);
  const labels = uniqueStrings([
    ...insights.objects,
    ...insights.formulas,
    ...insights.peoplePlaces,
    ...subjectObjects,
  ]).slice(0, Math.max(6, zones.length));

  return zones.map((zone, index) => {
    const label = labels[index % labels.length] ?? `${zone.label} prop`;
    const lower = `${subject} ${zone.label} ${label}`.toLocaleLowerCase();

    return {
      id: `${zone.id}-decor-${index + 1}`,
      label,
      kind: inferDecorativeKind(lower),
      zoneId: zone.id,
      detail: `${label} anchors the ${zone.label} and reflects ${zone.purpose}.`,
    };
  });
}

function assignObstacleZone(
  obstacle: PlannedObstacle,
  index: number,
  zones: PlannedRoomZone[],
  insights: ContentInsights,
): PlannedObstacle {
  const roleZone =
    obstacle.puzzleRole === "final"
      ? zones.find((zone) => zone.direction === "back")
      : obstacle.puzzleRole === "key"
        ? zones.find((zone) => zone.direction === "corner") ??
          zones.find((zone) => zone.direction === "right")
        : undefined;
  const zoneOffset = zoneOffsetFromInsights(insights);
  const fallbackZone = zones[(index + zoneOffset) % zones.length];
  const nonFinalZone =
    obstacle.puzzleRole !== "final" && fallbackZone?.direction === "back"
      ? zones[(index + zoneOffset + 1) % zones.length]
      : fallbackZone;
  const preferredZone =
    roleZone ??
    zones.find((zone) => zone.id === obstacle.elementId) ??
    nonFinalZone ??
    zones[0];

  return {
    ...obstacle,
    zoneId: preferredZone?.id ?? "central-worktable",
    zoneLabel: preferredZone?.label ?? "Central Worktable",
    zoneDirection: preferredZone?.direction ?? "center",
    placementSurface: placementSurfaceForDirection(preferredZone?.direction ?? "center"),
    contentTags: uniqueStrings([
      ...extractKeywords(
        `${obstacle.roomObjectLabel} ${obstacle.objectType} ${obstacle.question.prompt}`,
        "",
        "",
      ).slice(0, 4),
      ...insights.keywords.slice(index, index + 2),
    ]),
  };
}

function zoneOffsetFromInsights(insights: ContentInsights) {
  const seed = insights.keywords.join("");

  if (!seed) {
    return 0;
  }

  return seed
    .split("")
    .reduce((total, char) => total + char.charCodeAt(0), 0) % 4;
}

function linkObstacleClues(obstacles: PlannedObstacle[]): PlannedObstacle[] {
  return obstacles.map((obstacle, index) => {
    const nextObstacle = obstacles[index + 1];

    if (!nextObstacle) {
      return obstacle;
    }

    const action =
      obstacle.unlockMode === "relay"
        ? "unlocks a relay glow at"
        : "points your next search toward";

    return {
      ...obstacle,
      nextClue: `${obstacle.rewardItem} ${action} the ${nextObstacle.zoneLabel}. Look ${directionPhrase(nextObstacle.zoneDirection)} for ${nextObstacle.roomObjectLabel}.`,
    };
  });
}

function inferLevelTheme(
  subject: string,
  topic: string,
  insights: ContentInsights,
) {
  const focus = insights.keywords.slice(0, 3).join(", ");

  return focus
    ? `${subject} / ${topic}: ${focus}`
    : `${subject} / ${topic}`;
}

function placementSurfaceForDirection(direction: PlannedRoomDirection) {
  const surfaces: Record<PlannedRoomDirection, string> = {
    front: "front wall display",
    left: "left wall station",
    right: "right wall station",
    back: "rear wall or exit alcove",
    center: "central table or suspended plinth",
    ceiling: "overhead rail or hanging mechanism",
    floor: "floor grid or inset marker",
    corner: "corner shelf or hidden alcove",
  };

  return surfaces[direction];
}

function directionPhrase(direction: PlannedRoomDirection) {
  const phrases: Record<PlannedRoomDirection, string> = {
    front: "toward the front wall",
    left: "to the left",
    right: "to the right",
    back: "behind you",
    center: "near the middle of the room",
    ceiling: "up toward the ceiling",
    floor: "down at the floor markings",
    corner: "into the corner alcove",
  };

  return phrases[direction];
}

function inferTheme(subject: string, topic: string, title: string) {
  const haystack = `${subject} ${topic} ${title}`.toLocaleLowerCase();

  if (includesAny(haystack, ["physics", "gravity", "space", "force", "circuit"])) {
    return "Antigravity Space Lab";
  }
  if (haystack.includes("math")) {
    return "Math Vault";
  }
  if (haystack.includes("chem")) {
    return "Chemistry Lab";
  }
  if (haystack.includes("history")) {
    return "History Archive";
  }
  if (haystack.includes("biology")) {
    return "Biology Greenhouse";
  }

  return "Generated Escape Room";
}

function inferRoomStyle(subject: string, topic: string, theme: string, title: string) {
  const haystack = `${subject} ${topic} ${theme} ${title}`.toLocaleLowerCase();

  if (includesAny(haystack, ["physics", "gravity", "space", "force", "circuit", "orbital", "antigravity"])) {
    return "antigravity-space-lab";
  }
  if (includesAny(haystack, ["math", "algebra", "number", "vault"])) {
    return "math-vault";
  }
  if (includesAny(haystack, ["chem", "reaction", "acid", "lab"])) {
    return "chemistry-lab";
  }
  if (includesAny(haystack, ["history", "archive", "source", "chronology"])) {
    return "history-archive";
  }
  if (includesAny(haystack, ["biology", "cell", "plant", "ecosystem"])) {
    return "biology-greenhouse";
  }

  return "adaptive-escape-room";
}

function inferAestheticPrompt(subject: string, topic: string, roomStyle: string) {
  if (roomStyle === "antigravity-space-lab") {
    return "Polished anti-gravity physics learning station with curved white and graphite walls, dark observation windows, floating physics apparatus, glowing measurement grids, and clean cyan-violet space lighting.";
  }
  if (roomStyle === "chemistry-lab") {
    return "Clean modern chemistry teaching lab with white counters, cool gray surfaces, stainless steel benches, glassware, reagent shelves, pH meters, litmus trays, burette stands, safety labels, and soft blue lab lighting.";
  }

  return `${subject} escape room based on ${topic}, with discoverable puzzle objects generated from the uploaded questions.`;
}

function inferGuideLabel(subject: string, roomStyle: string) {
  if (roomStyle === "antigravity-space-lab") {
    return "Mission Guide Hologram";
  }
  if (roomStyle === "chemistry-lab") {
    return "Lab Guide Station";
  }

  return `${subject} Guide Hologram`;
}

function inferFinalDoorLabel(subject: string, roomStyle: string) {
  if (roomStyle === "antigravity-space-lab") {
    return "Airlock Exit";
  }
  if (roomStyle === "chemistry-lab") {
    return "Lab Safety Door";
  }

  return `${subject} Escape Door`;
}

function normalizeInteractionType(
  value: unknown,
  fallback: PlannedInteractionType,
): PlannedInteractionType {
  const normalized = String(value ?? "").toLocaleLowerCase();
  const validTypes: PlannedInteractionType[] = [
    "arrange",
    "calibrate",
    "classify",
    "dial",
    "inspect",
    "lock",
    "mix",
  ];

  return validTypes.includes(normalized as PlannedInteractionType)
    ? (normalized as PlannedInteractionType)
    : fallback;
}

function normalizePuzzleRole(value: unknown, fallback: PlannedPuzzleRole): PlannedPuzzleRole {
  if (value === "obstacle" || value === "key" || value === "final") {
    return value;
  }

  return fallback;
}

function getQuestionPrompt(question?: GeneratedQuestion): string | undefined {
  return textValue(question?.prompt ?? question?.question ?? question?.text);
}

function getAcceptedAnswers(question?: GeneratedQuestion): string[] {
  return [
    ...(question?.acceptedAnswers ?? []),
    ...(question?.acceptableAnswers ?? []),
    ...toStringArray(question?.correctAnswer),
    ...toStringArray(question?.answer),
  ];
}

function questionSignature(item: FlattenedQuestion) {
  return String(item.question.id ?? `${item.levelNumber ?? "loose"}-${item.questionIndex}`);
}

function textOrFallback(value: unknown, fallback: string): string {
  return textValue(value) ?? fallback;
}

function textValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }
  if (typeof value === "number") {
    return String(value);
  }

  return undefined;
}

function toRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function toStringArray(value?: string | readonly string[]): string[] {
  if (typeof value === "string") {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }

  return [];
}

function toStringArrayFromUnknown(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }

  return [];
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter((value) => value.trim().length > 0)));
}

function includesAny(value: string, needles: string[]) {
  return needles.some((needle) => value.includes(needle));
}

const stopWords = new Set([
  "about",
  "after",
  "again",
  "answer",
  "because",
  "before",
  "being",
  "between",
  "chapter",
  "correct",
  "define",
  "describe",
  "during",
  "escape",
  "example",
  "final",
  "first",
  "given",
  "which",
  "while",
  "where",
  "would",
  "should",
  "could",
  "their",
  "there",
  "these",
  "those",
  "through",
  "using",
  "question",
  "physics",
  "chemistry",
  "history",
  "mathematics",
]);

const subjectKeywordHints: Record<string, string[]> = {
  chemistry: [
    "acid",
    "alkali",
    "base",
    "bond",
    "compound",
    "concentration",
    "electron",
    "equilibrium",
    "molecule",
    "oxidation",
    "reaction",
    "reagent",
    "titration",
  ],
  physics: [
    "acceleration",
    "circuit",
    "current",
    "diffraction",
    "energy",
    "field",
    "force",
    "frequency",
    "momentum",
    "oscillation",
    "pressure",
    "voltage",
    "wave",
  ],
  history: [
    "archive",
    "battle",
    "century",
    "empire",
    "evidence",
    "government",
    "revolution",
    "senate",
    "source",
    "treaty",
    "war",
  ],
  mathematics: [
    "algebra",
    "calculus",
    "derivative",
    "equation",
    "function",
    "geometry",
    "gradient",
    "probability",
    "vector",
  ],
  biology: [
    "cell",
    "dna",
    "ecosystem",
    "enzyme",
    "evolution",
    "gene",
    "membrane",
    "organism",
    "protein",
    "respiration",
  ],
};

function extractKeywords(text: string, subject: string, topic: string): string[] {
  const normalized = text.toLocaleLowerCase();
  const counts = new Map<string, number>();
  const hints = Object.entries(subjectKeywordHints)
    .filter(([key]) => subject.toLocaleLowerCase().includes(key))
    .flatMap(([, values]) => values);

  [...normalized.matchAll(/\b[a-z][a-z-]{3,}\b/g)].forEach(([word]) => {
    if (stopWords.has(word)) {
      return;
    }

    counts.set(word, (counts.get(word) ?? 0) + (hints.includes(word) ? 4 : 1));
  });

  topic
    .toLocaleLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3 && !stopWords.has(word))
    .forEach((word) => counts.set(word, (counts.get(word) ?? 0) + 3));

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word)
    .slice(0, 12);
}

function extractFormulas(text: string): string[] {
  return uniqueStrings(
    [...text.matchAll(/\b[A-Za-z][A-Za-z0-9_()]*\s*=\s*[^.;\n]{1,34}/g)]
      .map(([formula]) => formula.replace(/\s+/g, " ").trim())
      .filter((formula) => formula.length <= 42),
  ).slice(0, 6);
}

function extractPeoplePlaces(text: string): string[] {
  return uniqueStrings(
    [...text.matchAll(/\b[A-Z][a-z]+(?:\s+(?:of|the|de|[A-Z][a-z]+)){0,3}\b/g)]
      .map(([value]) => value.trim())
      .filter((value) =>
        value.length > 4 &&
        !includesAny(value.toLocaleLowerCase(), [
          "what",
          "which",
          "when",
          "where",
          "study",
          "escape",
          "physics",
          "chemistry",
        ]),
      ),
  ).slice(0, 8);
}

function extractProcesses(text: string, subject: string): string[] {
  const normalized = text.toLocaleLowerCase();
  const processWords = [
    "calibration",
    "diffraction",
    "damping",
    "equilibrium",
    "interference",
    "oscillation",
    "oxidation",
    "reduction",
    "reaction",
    "respiration",
    "photosynthesis",
    "revolution",
    "migration",
    "integration",
    "differentiation",
  ];
  const subjectHints = subjectKeywordHints[subject.toLocaleLowerCase()] ?? [];

  return uniqueStrings(
    [...processWords, ...subjectHints]
      .filter((word) => normalized.includes(word))
      .slice(0, 8),
  );
}

function extractContentObjects(
  text: string,
  subject: string,
  elements: RoomMapElement[],
): string[] {
  const normalized = text.toLocaleLowerCase();
  const objectCatalog = [
    "airlock",
    "archive drawer",
    "battle map",
    "burette",
    "cabinet",
    "circuit board",
    "emperor bust",
    "force diagram",
    "fume hood",
    "gene panel",
    "glassware",
    "gyroscope",
    "lab notebook",
    "lens",
    "map",
    "molecular model",
    "pendulum",
    "ph meter",
    "prism",
    "pulley",
    "reagent shelf",
    "scroll",
    "senate tablet",
    "spectrometer",
    "spring",
    "telescope",
    "timeline",
    "war dispatch",
    "wave tank",
  ];
  const elementNames = elements
    .map((element) => element.name)
    .filter((name): name is string => Boolean(name));
  const inferred = objectCatalog.filter((object) => normalized.includes(object));
  const fallback = subjectDecorativeDefaults(subject);

  return uniqueStrings([...elementNames, ...inferred, ...fallback]).slice(0, 12);
}

function subjectDecorativeDefaults(subject: string): string[] {
  const normalized = subject.toLocaleLowerCase();

  if (normalized.includes("chem")) {
    return ["lab notebook", "molecular model", "reagent shelf", "burette", "pH meter", "safety sign"];
  }
  if (normalized.includes("physics")) {
    return ["force diagram", "gyroscope", "prism", "circuit board", "spring", "pendulum"];
  }
  if (normalized.includes("history")) {
    return ["scroll", "battle map", "artifact case", "senate tablet", "timeline", "inscription"];
  }
  if (normalized.includes("math")) {
    return ["equation wall", "geometry grid", "number dial", "proof tablet", "vector rail", "graph panel"];
  }
  if (normalized.includes("biology")) {
    return ["specimen pod", "microscope", "gene panel", "leaf sample", "cell diagram", "culture dish"];
  }

  return ["notebook", "diagram", "tool rack", "reference shelf", "locked case", "wall label"];
}

function inferDecorativeKind(value: string): PlannedDecorativeObjectKind {
  if (includesAny(value, ["formula", "equation", "graph", "vector"])) {
    return "formula";
  }
  if (includesAny(value, ["diagram", "map", "timeline", "panel"])) {
    return "diagram";
  }
  if (includesAny(value, ["scroll", "document", "dispatch", "tablet", "notebook"])) {
    return "document";
  }
  if (includesAny(value, ["machine", "spectrometer", "meter", "circuit", "airlock", "hood"])) {
    return "machine";
  }
  if (includesAny(value, ["burette", "gyroscope", "pendulum", "prism", "lens", "microscope", "tool"])) {
    return "equipment";
  }
  if (includesAny(value, ["specimen", "sample", "cell", "gene", "plant"])) {
    return "specimen";
  }
  if (includesAny(value, ["shelf", "table", "cabinet", "drawer"])) {
    return "furniture";
  }

  return "artifact";
}

function normalizeText(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function isBrokenSourceFragment(value: string) {
  const normalized = normalizeText(value).replace(/[“”"]/g, "");

  return normalized === "(e.g" || normalized === "e.g" || normalized.length <= 4;
}

function shorten(value: string, maxLength: number) {
  const compact = value.replace(/\s+/g, " ").trim();

  return compact.length > maxLength
    ? `${compact.slice(0, maxLength - 3).trim()}...`
    : compact;
}

function slugify(value: string) {
  return value
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function titleCase(value: string) {
  return value.replace(/\w\S*/g, (word) =>
    `${word.charAt(0).toLocaleUpperCase()}${word.slice(1)}`,
  );
}
