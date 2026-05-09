import { useCallback, useEffect, useMemo, useState } from "react";
import type { RoomResult, RoomResultStatus } from "./types";
import type { GeneratedLevel, GeneratedQuestion, GeneratedRoom } from "./generatedRoom";
import {
  mockGuideHintProvider,
  type GuideHintProvider,
  type GuideHintResponse,
} from "./guideProvider";

export type GameRoom = GeneratedRoom & {
  id?: string | number;
  roomId?: string | number;
  name?: string;
  title?: string;
  theme?: string;
  subject?: string;
  chapter?: string | number;
  topic?: string;
};

export type GameQuestion = GeneratedQuestion & {
  id: string;
  prompt?: string;
  question?: string;
  text?: string;
  acceptedAnswers?: readonly string[];
  acceptableAnswers?: readonly string[];
  answer?: string | string[];
  correctAnswer?: string | string[];
  hint?: string;
};

export type GameLevel = GeneratedLevel & {
  levelNumber?: number;
  rewardItem?: string;
  reward?: string;
};

export type GameStatus = "playing" | "completed" | "failed";

export type UseGameSessionOptions<TRoom extends GameRoom = GameRoom> = {
  rooms?: readonly TRoom[];
  initialRoomId?: string;
  initialLevel?: number;
  initialInventory?: readonly string[];
  initialLives?: number;
  guideHintProvider?: GuideHintProvider;
  now?: () => Date;
};

export type SubmitAnswerResult = {
  questionId: string;
  correct: boolean;
  isCorrect: boolean;
  alreadyAnswered: boolean;
};

export type SubmitAnswerOptions = {
  forceCorrect?: boolean;
};

export type CallGuideResult = {
  guide: GuideHintResponse;
  livesRemaining: number;
  guideCallsUsed: number;
  status: GameStatus;
};

const DEFAULT_LIVES = 3;
const getDefaultNow = () => new Date();

export function useGameSession<TRoom extends GameRoom = GameRoom>({
  rooms = [],
  initialRoomId,
  initialLevel = 1,
  initialInventory = [],
  initialLives = DEFAULT_LIVES,
  guideHintProvider = mockGuideHintProvider,
  now = getDefaultNow,
}: UseGameSessionOptions<TRoom> = {}) {
  const firstRoomId = getRoomId(rooms[0]);
  const startingRoomId = initialRoomId ?? firstRoomId;
  const [activeRoomId, setActiveRoomId] = useState<string | undefined>(
    startingRoomId,
  );
  const [currentLevel, setCurrentLevel] = useState(initialLevel);
  const [answeredQuestionIds, setAnsweredQuestionIds] = useState<string[]>([]);
  const [completedLevelIds, setCompletedLevelIds] = useState<string[]>([]);
  const [inventory, setInventory] = useState<string[]>([...initialInventory]);
  const [completedRooms, setCompletedRooms] = useState<string[]>([]);
  const [livesRemaining, setLivesRemaining] = useState(initialLives);
  const [guideCallsUsed, setGuideCallsUsed] = useState(0);
  const [latestGuideHint, setLatestGuideHint] =
    useState<GuideHintResponse | null>(null);
  const [startTime, setStartTime] = useState(() => now());
  const [elapsedTime, setElapsedTime] = useState(0);
  const [status, setStatus] = useState<GameStatus>("playing");

  const activeRoom = useMemo(
    () => rooms.find((room) => getRoomId(room) === activeRoomId),
    [activeRoomId, rooms],
  );
  const maxLevel = getMaxLevel(activeRoom);

  useEffect(() => {
    if (status !== "playing") {
      return undefined;
    }

    const updateElapsedTime = () =>
      setElapsedTime(calculateElapsedSeconds(startTime, now()));

    updateElapsedTime();
    const timerId = window.setInterval(updateElapsedTime, 1_000);

    return () => window.clearInterval(timerId);
  }, [now, startTime, status]);

  const submitAnswer = useCallback(
    (
      question: GameQuestion,
      answer: string,
      options: SubmitAnswerOptions = {},
    ): SubmitAnswerResult => {
      const alreadyAnswered = answeredQuestionIds.includes(question.id);
      const correct =
        !alreadyAnswered &&
        (options.forceCorrect === true || isAnswerCorrect(question, answer));

      if (correct) {
        setAnsweredQuestionIds((ids) => addUnique(ids, question.id));
      }

      return {
        questionId: question.id,
        correct,
        isCorrect: correct,
        alreadyAnswered,
      };
    },
    [answeredQuestionIds],
  );

  const callGuide = useCallback(
    async (question: GameQuestion, roomOverride?: GameRoom): Promise<CallGuideResult> => {
      const room = roomOverride ?? activeRoom;
      const nextLives = Math.max(0, livesRemaining - 1);
      const nextGuideCalls = guideCallsUsed + 1;
      const guide = await guideHintProvider({
        roomTheme: getRoomTheme(room),
        subject: getRoomSubject(room),
        chapter: getRoomChapter(room),
        topic: getRoomTopic(room),
        questionPrompt: getQuestionPrompt(question),
        existingHint: question.hint,
        explanation: toOptionalDisplayString(question.explanation),
        acceptedAnswers: getAcceptedAnswers(question),
        guideName: getRoomGuideName(room),
        guideRole: getRoomGuideRole(room),
        guideImageUrl: getRoomGuideImageUrl(room),
        guideCostume: getRoomGuideCostume(room),
      });
      const nextStatus = nextLives === 0 ? "failed" : status;

      setLatestGuideHint(guide);
      setGuideCallsUsed(nextGuideCalls);
      setLivesRemaining(nextLives);

      if (nextLives === 0) {
        setElapsedTime(calculateElapsedSeconds(startTime, now()));
        setStatus("failed");
      }

      return {
        guide,
        livesRemaining: nextLives,
        guideCallsUsed: nextGuideCalls,
        status: nextStatus,
      };
    },
    [
      activeRoom,
      guideCallsUsed,
      guideHintProvider,
      livesRemaining,
      now,
      startTime,
      status,
    ],
  );

  const completeLevel = useCallback((level: GameLevel) => {
    const levelId = getLevelId(level, currentLevel);
    const alreadyCompleted = completedLevelIds.includes(levelId);

    if (!alreadyCompleted) {
      setCompletedLevelIds((levelIds) => addUnique(levelIds, levelId));
      setInventory((items) => addUniqueMaybe(items, getRewardItem(level)));
    }

    setCurrentLevel((levelNumber) => Math.min(levelNumber + 1, maxLevel));

    return {
      completedLevelId: levelId,
      alreadyCompleted,
      nextLevel: Math.min(currentLevel + 1, maxLevel),
      rewardItem: getRewardItem(level),
    };
  }, [completedLevelIds, currentLevel, maxLevel]);

  const completeRoom = useCallback((roomOverride?: GameRoom) => {
    const room = roomOverride ?? activeRoom;
    const roomId = getRoomId(room);
    const finalElapsedTime = calculateElapsedSeconds(startTime, now());

    setElapsedTime(finalElapsedTime);
    setStatus("completed");

    if (roomId) {
      setCompletedRooms((roomIds) => addUnique(roomIds, roomId));
    }

    return {
      roomId,
      status: "completed" as const,
      elapsedTime: finalElapsedTime,
    };
  }, [activeRoom, now, startTime]);

  const collectItem = useCallback((item?: string) => {
    if (!item || item.trim().length === 0) {
      return {
        item,
        collected: false,
      };
    }

    setInventory((items) => addUnique(items, item));

    return {
      item,
      collected: true,
    };
  }, []);

  const failRoom = useCallback(() => {
    const finalElapsedTime = calculateElapsedSeconds(startTime, now());

    setElapsedTime(finalElapsedTime);
    setStatus("failed");

    return {
      status: "failed" as const,
      elapsedTime: finalElapsedTime,
    };
  }, [now, startTime]);

  const resetRoom = useCallback(() => {
    const resetStartTime = now();

    setActiveRoomId(startingRoomId);
    setCurrentLevel(initialLevel);
    setAnsweredQuestionIds([]);
    setCompletedLevelIds([]);
    setInventory([...initialInventory]);
    setCompletedRooms([]);
    setLivesRemaining(initialLives);
    setGuideCallsUsed(0);
    setLatestGuideHint(null);
    setStartTime(resetStartTime);
    setElapsedTime(0);
    setStatus("playing");

    return {
      activeRoomId: startingRoomId,
      currentLevel: initialLevel,
      startTime: resetStartTime,
    };
  }, [initialInventory, initialLevel, initialLives, now, startingRoomId]);

  const buildRoomResult = useCallback(
    (playerName?: string): RoomResult => {
      const finalElapsedTime =
        status === "playing"
          ? calculateElapsedSeconds(startTime, now())
          : elapsedTime;
      const resultStatus: RoomResultStatus =
        status === "completed" ? "completed" : "failed";

      return {
        playerName: playerName?.trim() || undefined,
        roomId: activeRoomId ?? "unknown-room",
        roomTheme: getRoomTheme(activeRoom),
        status: resultStatus,
        livesRemaining,
        guideCallsUsed,
        roomsCompleted: completedRooms,
        inventory,
        timeTakenSeconds: finalElapsedTime,
        completedAt: now().toISOString(),
      };
    },
    [
      activeRoom,
      activeRoomId,
      completedRooms,
      elapsedTime,
      guideCallsUsed,
      inventory,
      livesRemaining,
      now,
      startTime,
      status,
    ],
  );

  return {
    activeRoom,
    activeRoomId,
    currentLevel,
    answeredQuestionIds,
    completedLevelIds,
    inventory,
    completedRooms,
    livesRemaining,
    guideCallsUsed,
    latestGuideHint,
    startTime,
    elapsedTime,
    status,
    setActiveRoomId,
    submitAnswer,
    callGuide,
    completeLevel,
    collectItem,
    completeRoom,
    failRoom,
    resetRoom,
    buildRoomResult,
  };
}

export function calculateElapsedSeconds(startTime: Date, endTime = new Date()) {
  return Math.max(0, Math.floor((endTime.getTime() - startTime.getTime()) / 1000));
}

export function isAnswerCorrect(question: GameQuestion, submittedAnswer: string) {
  const acceptedAnswers = getAcceptedAnswers(question);

  if (acceptedAnswers.length === 0) {
    return false;
  }

  const normalizedSubmitted = normalizeAnswer(submittedAnswer);

  return acceptedAnswers.some(
    (acceptedAnswer) => normalizeAnswer(acceptedAnswer) === normalizedSubmitted,
  );
}

function getAcceptedAnswers(question: GameQuestion): string[] {
  return [
    ...(question.acceptedAnswers ?? []),
    ...(question.acceptableAnswers ?? []),
    ...toStringArray(question.correctAnswer),
    ...toStringArray(question.answer),
  ];
}

function normalizeAnswer(answer: string): string {
  return answer.trim().toLocaleLowerCase();
}

function getRoomId(room?: GameRoom): string | undefined {
  const id = room?.id ?? room?.roomId;

  return id === undefined ? undefined : String(id);
}

function getRoomTheme(room?: GameRoom): string {
  return toDisplayString(room?.theme, "Mystery Room");
}

function getRoomSubject(room?: GameRoom): string {
  return toDisplayString(room?.subject, "General");
}

function getRoomChapter(room?: GameRoom): string {
  return toDisplayString(room?.chapter, "Unassigned");
}

function getRoomTopic(room?: GameRoom): string {
  return toDisplayString(room?.topic ?? room?.title ?? room?.name, "Escape Room");
}

function getRoomGuideName(room?: GameRoom): string | undefined {
  return toOptionalDisplayString(room?.npc?.name);
}

function getRoomGuideRole(room?: GameRoom): string | undefined {
  return toOptionalDisplayString(room?.npc?.role);
}

function getRoomGuideImageUrl(room?: GameRoom): string | undefined {
  return toOptionalDisplayString(room?.npc?.avatarImagePath);
}

function getRoomGuideCostume(room?: GameRoom): string | undefined {
  return toOptionalDisplayString(room?.npc?.description);
}

function getMaxLevel(room?: GameRoom): number {
  const levels = room?.levels ?? [];
  const numberedLevelMax = levels.reduce((maxLevel, level) => {
    const levelNumber = typeof level.levelNumber === "number" ? level.levelNumber : 0;

    return Math.max(maxLevel, levelNumber);
  }, 0);

  return Math.max(numberedLevelMax, levels.length, 1);
}

function getQuestionPrompt(question: GameQuestion): string {
  return toDisplayString(
    question.prompt ?? question.question ?? question.text,
    "Current question",
  );
}

function getLevelId(level: GameLevel, fallbackLevelNumber: number): string {
  return String(level.id ?? level.levelNumber ?? fallbackLevelNumber);
}

function getRewardItem(level?: GameLevel): string | undefined {
  const reward = level?.rewardItem ?? level?.reward;

  return typeof reward === "string" && reward.trim().length > 0
    ? reward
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

function toDisplayString(value: unknown, fallback: string): string {
  return toOptionalDisplayString(value) ?? fallback;
}

function toOptionalDisplayString(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim().length > 0) {
    return value;
  }

  if (typeof value === "number") {
    return String(value);
  }

  return undefined;
}

function addUnique(items: string[], item: string) {
  return items.includes(item) ? items : [...items, item];
}

function addUniqueMaybe(items: string[], item: string | undefined) {
  return item ? addUnique(items, item) : items;
}
