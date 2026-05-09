import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { GeneratedNarrationCue, GeneratedRoom, GeneratedRoomNpc } from "./generatedRoom";
import type { RoomResultStats } from "./gameResultExport";
import type { GuideHintResponse } from "./guideProvider";
import type { AnswerCheckResult } from "./answerGrader";
import { QuestionPanel, type QuestionPanelQuestion } from "./QuestionPanel";
import {
  RoomScene3D,
  type RoomSceneInspection,
} from "./RoomScene3D";
import { planGeneratedRoom, type PlannedObstacle } from "./roomPlanner";
import { useGameSession } from "./useGameSession";
import { speakGuideMessage, speakNarrationCue } from "./voice";

export type RoomPlayScreenProps = {
  room: GeneratedRoom;
  className?: string;
  onAttemptFinished?: (roomResult: RoomResultStats) => void;
  onAttemptReset?: () => void;
};

const styles: Record<string, CSSProperties> = {
  finishedScreen: {
    minHeight: "100vh",
    display: "grid",
    alignContent: "center",
    gap: "18px",
    padding: "72px clamp(18px, 6vw, 72px)",
    color: "#eef8f8",
    background:
      "radial-gradient(circle at 50% 20%, rgba(141, 247, 255, 0.18), transparent 28%), linear-gradient(180deg, #061019, #0d1e28)",
  },
  finishedPanel: {
    display: "grid",
    gap: "14px",
    width: "min(780px, 100%)",
    border: "1px solid rgba(169, 213, 216, 0.26)",
    borderRadius: "8px",
    background: "rgba(5, 16, 24, 0.82)",
    padding: "22px",
    boxShadow: "0 26px 72px rgba(0, 0, 0, 0.38)",
  },
  eyebrow: {
    margin: 0,
    color: "#8ff7ff",
    fontSize: "0.78rem",
    fontWeight: 900,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  title: {
    margin: 0,
    fontSize: "clamp(1.8rem, 5vw, 3.2rem)",
    lineHeight: 1.05,
  },
  copy: {
    margin: 0,
    color: "#cfe5e7",
    lineHeight: 1.55,
  },
  statGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
    gap: "10px",
  },
  stat: {
    border: "1px solid rgba(169, 213, 216, 0.18)",
    borderRadius: "8px",
    background: "rgba(238, 248, 248, 0.08)",
    padding: "12px",
  },
  statLabel: {
    display: "block",
    color: "#8ff7ff",
    fontSize: "0.72rem",
    fontWeight: 900,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
  },
  statValue: {
    display: "block",
    marginTop: "4px",
    color: "#ffffff",
    fontSize: "1rem",
    fontWeight: 900,
  },
  button: {
    width: "fit-content",
    border: "0",
    borderRadius: "8px",
    background: "#ffcf70",
    color: "#071018",
    cursor: "pointer",
    fontWeight: 900,
    padding: "12px 15px",
  },
};

function formatTimer(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function toPanelQuestions(obstacle: PlannedObstacle): QuestionPanelQuestion[] {
  const questions = obstacle.questions.length > 0
    ? obstacle.questions
    : [obstacle.question];

  return questions.map((question) => ({
    ...question,
    id: question.id,
    acceptedAnswers: question.acceptedAnswers,
  }));
}

function toSessionQuestion(question: QuestionPanelQuestion) {
  return {
    ...question,
    id: question.id ?? "question",
    acceptedAnswers: question.acceptedAnswers,
  };
}

function isMathLike(subject: string, obstacle?: PlannedObstacle) {
  const haystack = `${subject} ${obstacle?.interactionType ?? ""} ${obstacle?.objectType ?? ""}`.toLocaleLowerCase();

  return (
    haystack.includes("math") ||
    haystack.includes("algebra") ||
    haystack.includes("dial") ||
    haystack.includes("number lock")
  );
}

function addUnique(items: string[], item: string) {
  return items.includes(item) ? items : [...items, item];
}

type NpcLevelCueKind = "intro" | "hint" | "success" | "failure";

function getRoomIntroCue(room: GeneratedRoom): GeneratedNarrationCue | null {
  return room.narration?.roomIntro ?? room.npc?.dialogue?.roomIntro ?? null;
}

function getRoomCompleteCue(room: GeneratedRoom): GeneratedNarrationCue | null {
  return room.narration?.roomComplete ?? room.npc?.dialogue?.roomComplete ?? null;
}

function getNpcLevelCue(
  room: GeneratedRoom,
  levelNumber: number | undefined,
  cueKind: NpcLevelCueKind,
): GeneratedNarrationCue | null {
  if (typeof levelNumber !== "number") {
    return null;
  }

  const dialogue = room.npc?.dialogue?.levels?.find(
    (levelDialogue) => levelDialogue.levelNumber === levelNumber,
  );

  return dialogue?.[cueKind] ?? null;
}

function getLevelTransitionCue(
  room: GeneratedRoom,
  fromLevelNumber: number | undefined,
): GeneratedNarrationCue | null {
  if (typeof fromLevelNumber !== "number") {
    return null;
  }

  return (
    room.narration?.levelTransitions?.find(
      (cue) => cue.levelNumber === fromLevelNumber,
    ) ?? null
  );
}

function initialChainMessage(
  plannedRoom: ReturnType<typeof planGeneratedRoom>,
  isPhysicsRoom: boolean,
) {
  const firstObstacle = plannedRoom.obstacles[0];

  if (!firstObstacle) {
    return isPhysicsRoom
      ? "Find the first cyan physics signal and inspect it to begin the chain."
      : "Explore the room and inspect the first active clue object to begin the chain.";
  }

  return `Start at the ${firstObstacle.zoneLabel}. Move close to ${firstObstacle.roomObjectLabel}, then hover or click to inspect it.`;
}

export function RoomPlayScreen({
  room,
  className,
  onAttemptFinished,
  onAttemptReset,
}: RoomPlayScreenProps) {
  const plannedRoom = useMemo(() => planGeneratedRoom(room), [room]);
  const roomId = plannedRoom.roomId;
  const isPhysicsRoom = plannedRoom.roomStyle === "antigravity-space-lab";
  const hasReportedFinishedRef = useRef(false);
  const spokenRoomIntroRef = useRef<string | null>(null);
  const spokenNarrationKeysRef = useRef(new Set<string>());
  const [activeInspection, setActiveInspection] =
    useState<RoomSceneInspection | null>(null);
  const [solvedObstacleIds, setSolvedObstacleIds] = useState<string[]>([]);
  const [chainMessage, setChainMessage] = useState<string | null>(() =>
    plannedRoom.isSequential
      ? initialChainMessage(plannedRoom, isPhysicsRoom)
      : null,
  );
  const [isGuidePanelOpen, setIsGuidePanelOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const session = useGameSession({
    rooms: [{ ...room, id: roomId }],
    initialRoomId: roomId,
  });

  const finalUnlocked = plannedRoom.obstacles.every((obstacle) =>
    solvedObstacleIds.includes(obstacle.id),
  );
  const selectedObstacle = activeInspection?.obstacle;
  const selectedQuestions = selectedObstacle ? toPanelQuestions(selectedObstacle) : [];
  const selectedAlreadySolved = selectedObstacle
    ? solvedObstacleIds.includes(selectedObstacle.id)
    : false;
  const questionInputMode = isMathLike(plannedRoom.subject, selectedObstacle)
    ? "type"
    : "speech";

  const speakCueOnce = useCallback(
    (key: string, cue: GeneratedNarrationCue | null | undefined) => {
      if (!cue || spokenNarrationKeysRef.current.has(key)) {
        return;
      }

      spokenNarrationKeysRef.current.add(key);
      void speakNarrationCue(cue);
    },
    [],
  );

  useEffect(() => {
    hasReportedFinishedRef.current = false;
    spokenNarrationKeysRef.current.clear();
    setActiveInspection(null);
    setSolvedObstacleIds([]);
    setChainMessage(
      plannedRoom.isSequential
        ? initialChainMessage(plannedRoom, isPhysicsRoom)
        : null,
    );
    setIsGuidePanelOpen(false);
    setIsHelpOpen(false);

    if (spokenRoomIntroRef.current !== roomId) {
      spokenRoomIntroRef.current = roomId;
      void speakNarrationCue(getRoomIntroCue(room));
    }
  }, [isPhysicsRoom, plannedRoom, plannedRoom.isSequential, room, roomId]);

  const handleCorrectAnswer = useCallback(
    (
      question: QuestionPanelQuestion,
      answer: string,
      result: AnswerCheckResult,
    ) => {
      session.submitAnswer(toSessionQuestion(question), answer, {
        forceCorrect: result.correct,
      });

      const obstacle = activeInspection?.obstacle;

      if (obstacle) {
        setChainMessage(
          obstacle.puzzleRole === "final"
            ? obstacle.nextClue
            : "Answer accepted. Finish this station to unlock its reward.",
        );
      }
    },
    [activeInspection, session],
  );

  const handleIncorrectAnswer = useCallback(
    (question: QuestionPanelQuestion, answer: string, result: AnswerCheckResult) => {
      session.submitAnswer(toSessionQuestion(question), answer, {
        forceCorrect: result.correct,
      });

      const levelNumber = activeInspection?.obstacle?.sourceLevel;
      void speakNarrationCue(
        getNpcLevelCue(room, levelNumber, "failure") ??
          getNpcLevelCue(room, levelNumber, "hint"),
      );
    },
    [activeInspection, room, session],
  );

  const handlePuzzleContinue = useCallback(() => {
    const obstacle = activeInspection?.obstacle;

    if (!obstacle) {
      setActiveInspection(null);
      return;
    }

    session.collectItem(obstacle.rewardItem);
    setSolvedObstacleIds((ids) => addUnique(ids, obstacle.id));

    if (obstacle.puzzleRole === "final" || activeInspection.action === "exit") {
      setChainMessage(obstacle.nextClue);
      void speakNarrationCue(getRoomCompleteCue(room));
      session.completeRoom(room);
      return;
    }

    setChainMessage(obstacle.nextClue);
    void speakNarrationCue(
      getLevelTransitionCue(room, obstacle.sourceLevel) ??
        getNpcLevelCue(room, obstacle.sourceLevel, "success"),
    );
    setActiveInspection(null);
  }, [activeInspection, room, session]);

  const handleCallGuide = useCallback(
    async (question: QuestionPanelQuestion) => {
      const result = await session.callGuide(toSessionQuestion(question), room);

      setIsGuidePanelOpen(true);
      await speakGuideMessage(result.guide.message);
    },
    [room, session],
  );

  const handleInspectRoomObject = useCallback((inspection: RoomSceneInspection) => {
    setActiveInspection(inspection);

    if (inspection.action === "guide") {
      setIsGuidePanelOpen(true);
      speakCueOnce(`${roomId}:npc-room-intro`, room.npc?.dialogue?.roomIntro ?? null);
      return;
    }

    const levelNumber = inspection.obstacle?.sourceLevel;

    if (typeof levelNumber === "number") {
      speakCueOnce(
        `${roomId}:level-${levelNumber}:intro`,
        getNpcLevelCue(room, levelNumber, "intro"),
      );
    }
  }, [room, roomId, speakCueOnce]);

  const buildCurrentResult = useCallback((): RoomResultStats => {
    return session.buildRoomResult();
  }, [session]);

  useEffect(() => {
    if (session.status === "playing" || hasReportedFinishedRef.current) {
      return;
    }

    hasReportedFinishedRef.current = true;
    onAttemptFinished?.(buildCurrentResult());
  }, [buildCurrentResult, onAttemptFinished, session.status]);

  if (session.status === "completed") {
    return (
      <AttemptFinishedScreen
        className={className}
        title="Room Completed Successfully"
        subtitle="The final lock accepts your answer. The door opens."
        plannedRoomTitle={plannedRoom.title}
        status="completed"
        elapsedTime={session.elapsedTime}
        livesRemaining={session.livesRemaining}
        guideCallsUsed={session.guideCallsUsed}
        inventory={session.inventory}
      />
    );
  }

  if (session.status === "failed") {
    return (
      <AttemptFinishedScreen
        className={className}
        title="Room Failed"
        subtitle="All three hearts were spent calling the guide."
        plannedRoomTitle={plannedRoom.title}
        status="failed"
        elapsedTime={session.elapsedTime}
        livesRemaining={session.livesRemaining}
        guideCallsUsed={session.guideCallsUsed}
        inventory={session.inventory}
        guide={session.latestGuideHint}
        onRestart={() => {
          setSolvedObstacleIds([]);
          setActiveInspection(null);
          setIsGuidePanelOpen(false);
          hasReportedFinishedRef.current = false;
          session.resetRoom();
          onAttemptReset?.();
        }}
      />
    );
  }

  const screenClassName =
    `${className ?? "immersive-room-screen"} immersive-room-screen-${plannedRoom.roomStyle}${
      isPhysicsRoom ? " physics-room-screen" : ""
    }`;

  return (
    <main className={screenClassName} aria-label={plannedRoom.title}>
      <RoomScene3D
        room={room}
        plannedRoom={plannedRoom}
        solvedObstacleIds={solvedObstacleIds}
        livesRemaining={session.livesRemaining}
        selectedObjectId={activeInspection?.objectId}
        onInspect={handleInspectRoomObject}
      />

      <HeartsHud livesRemaining={session.livesRemaining} />

      {room.npc?.avatarImagePath ? (
        <NpcCompanionDock
          npc={room.npc}
          roomTheme={plannedRoom.theme}
          onReplayIntro={() =>
            void speakNarrationCue(room.npc?.dialogue?.roomIntro ?? getRoomIntroCue(room))
          }
        />
      ) : null}

      <button
        type="button"
        className="room-help-button"
        onClick={() => setIsHelpOpen(true)}
        aria-label="Show controls"
      >
        ?
      </button>

      <InventoryTray
        inventory={session.inventory}
        nextClue={chainMessage}
        isPhysicsRoom={isPhysicsRoom}
      />

      {activeInspection ? (
        <CenteredRoomPanel
          inspection={activeInspection}
          finalUnlocked={finalUnlocked}
          selectedAlreadySolved={selectedAlreadySolved}
          onClose={() => setActiveInspection(null)}
        >
          {selectedQuestions.length > 0 && !selectedAlreadySolved && (activeInspection.action !== "exit" || finalUnlocked) ? (
            <QuestionPanel
              className="question-panel"
              questions={selectedQuestions}
              questionContextLabel={selectedObstacle?.roomObjectLabel}
              defaultInputMode={questionInputMode}
              subject={plannedRoom.subject}
              topic={plannedRoom.topic}
              onCorrect={handleCorrectAnswer}
              onIncorrect={handleIncorrectAnswer}
              onCallGuide={handleCallGuide}
              onAllQuestionsComplete={handlePuzzleContinue}
              canCallGuide={session.livesRemaining > 0}
            />
          ) : null}
        </CenteredRoomPanel>
      ) : null}

      {isGuidePanelOpen && session.latestGuideHint ? (
        <GuideOverlay
          guide={session.latestGuideHint}
          livesRemaining={session.livesRemaining}
          onClose={() => setIsGuidePanelOpen(false)}
        />
      ) : null}

      {isHelpOpen ? (
        <HelpOverlay onClose={() => setIsHelpOpen(false)} />
      ) : null}
    </main>
  );
}

function CenteredRoomPanel({
  inspection,
  finalUnlocked,
  selectedAlreadySolved,
  children,
  onClose,
}: {
  inspection: RoomSceneInspection;
  finalUnlocked: boolean;
  selectedAlreadySolved: boolean;
  children?: ReactNode;
  onClose: () => void;
}) {
  const isLockedExit = inspection.action === "exit" && !finalUnlocked;

  return (
    <div className="room-modal-backdrop" role="presentation">
      <section className="room-modal" aria-labelledby="inspection-title" role="dialog" aria-modal="true">
        <div className="room-modal-header">
          <div>
            <p className="inspection-kicker">
              {inspection.action === "exit" ? "Final door" : "Discovered object"}
            </p>
            <h2 id="inspection-title">{inspection.title}</h2>
          </div>
          <button type="button" className="room-modal-close" onClick={onClose}>
            Close
          </button>
        </div>

        <p>{inspection.body}</p>
        {inspection.detail ? <p className="room-modal-detail">{inspection.detail}</p> : null}

        {isLockedExit ? (
          <p className="room-modal-detail">
            The final door is still waiting for the key clue. Search the room and solve the remaining objects.
          </p>
        ) : null}

        {selectedAlreadySolved ? (
          <div className="correct-state" role="status">
            <div className="correct-tick" aria-hidden="true">✓</div>
            <p>This mechanism has already been solved.</p>
          </div>
        ) : children}
      </section>
    </div>
  );
}

function HeartsHud({ livesRemaining }: { livesRemaining: number }) {
  return (
    <div className="immersive-hearts" aria-label={`${livesRemaining} lives remaining`}>
      {[0, 1, 2].map((heart) => (
        <span
          key={heart}
          className={heart < livesRemaining ? "heart is-full" : "heart"}
          aria-hidden="true"
        >
          ♥
        </span>
      ))}
    </div>
  );
}

function NpcCompanionDock({
  npc,
  roomTheme,
  onReplayIntro,
}: {
  npc: GeneratedRoomNpc;
  roomTheme: string;
  onReplayIntro: () => void;
}) {
  return (
    <aside className="npc-companion-dock" aria-label={`${npc.name ?? "Guide"} companion`}>
      <div className="npc-companion-portrait">
        <img src={npc.avatarImagePath} alt={npc.avatarAltText ?? ""} />
      </div>
      <div className="npc-companion-copy">
        <span>{npc.role ?? roomTheme}</span>
        <strong>{npc.name ?? "Room Guide"}</strong>
        <small>{roomTheme}</small>
      </div>
      <button type="button" onClick={onReplayIntro}>
        Voice
      </button>
    </aside>
  );
}

function InventoryTray({
  inventory,
  nextClue,
  isPhysicsRoom = false,
}: {
  inventory: string[];
  nextClue?: string | null;
  isPhysicsRoom?: boolean;
}) {
  return (
    <aside
      className={isPhysicsRoom ? "inventory-tray inventory-tray-physics" : "inventory-tray"}
      aria-label="Collected items"
    >
      {inventory.length > 0 ? (
        inventory.map((item) => (
          <span key={item}>{item}</span>
        ))
      ) : (
        <span className="inventory-empty">Tray awaiting first clue</span>
      )}
      {nextClue ? <p className="inventory-next-clue">{nextClue}</p> : null}
    </aside>
  );
}

function GuideOverlay({
  guide,
  livesRemaining,
  onClose,
}: {
  guide: GuideHintResponse;
  livesRemaining: number;
  onClose: () => void;
}) {
  const initials = guide.guideName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toLocaleUpperCase();

  return (
    <div className="guide-hologram-overlay" role="dialog" aria-label="AI guide dialogue">
      <section className="guide-panel">
        <div className="guide-portrait" aria-hidden="true">
          {guide.guideImageUrl ? (
            <img src={guide.guideImageUrl} alt="" />
          ) : (
            <span>{initials}</span>
          )}
        </div>
        <div className="guide-dialogue">
          <p className="guide-role">{guide.guideRole}</p>
          <h2>{guide.guideName}</h2>
          <p>{guide.message}</p>
          <p className="guide-costume">{guide.guideCostume}</p>
          <p className="guide-lives">Hearts remaining: {livesRemaining}</p>
          <div className="guide-actions">
            <button type="button" onClick={() => speakGuideMessage(guide.message)}>
              Replay voice
            </button>
            <button type="button" onClick={onClose}>
              Return
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function HelpOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="room-modal-backdrop" role="presentation">
      <section className="room-modal room-help-modal" aria-labelledby="help-title" role="dialog" aria-modal="true">
        <div className="room-modal-header">
          <div>
            <p className="inspection-kicker">Controls</p>
            <h2 id="help-title">Escape the room</h2>
          </div>
          <button type="button" className="room-modal-close" onClick={onClose}>
            Close
          </button>
        </div>
        <p>Walk with WASD or tap glowing floor pads. Drag to look around. Objects only glow when you are close, looking at them, or hovering over them.</p>
        <p>Find the room objects, solve their questions, collect the key clue, then open the final door.</p>
      </section>
    </div>
  );
}

function AttemptFinishedScreen({
  className,
  title,
  subtitle,
  plannedRoomTitle,
  status,
  elapsedTime,
  livesRemaining,
  guideCallsUsed,
  inventory,
  guide,
  onRestart,
}: {
  className?: string;
  title: string;
  subtitle: string;
  plannedRoomTitle: string;
  status: "completed" | "failed";
  elapsedTime: number;
  livesRemaining: number;
  guideCallsUsed: number;
  inventory: string[];
  guide?: GuideHintResponse | null;
  onRestart?: () => void;
}) {
  return (
    <main className={className} style={styles.finishedScreen} aria-labelledby="attempt-title">
      <section style={styles.finishedPanel}>
        <p style={styles.eyebrow}>{plannedRoomTitle}</p>
        <h1 id="attempt-title" style={styles.title}>{title}</h1>
        <p style={styles.copy}>{subtitle}</p>

        <section style={styles.statGrid} aria-label="Final stats">
          <Stat label="Status" value={status} />
          <Stat label="Lives left" value={livesRemaining} />
          <Stat label="Guide calls" value={guideCallsUsed} />
          <Stat label="Timer" value={formatTimer(elapsedTime)} />
        </section>

        {inventory.length > 0 ? (
          <InventoryTray inventory={inventory} />
        ) : null}

        {guide ? <GuideSummary guide={guide} livesRemaining={livesRemaining} /> : null}

        {onRestart ? (
          <button type="button" style={styles.button} onClick={onRestart}>
            Restart room
          </button>
        ) : null}
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={styles.stat}>
      <span style={styles.statLabel}>{label}</span>
      <span style={styles.statValue}>{value}</span>
    </div>
  );
}

function GuideSummary({
  guide,
  livesRemaining,
}: {
  guide: GuideHintResponse;
  livesRemaining: number;
}) {
  return (
    <section className="finished-guide-summary" aria-label="Last guide message">
      <p className="guide-role">{guide.guideRole}</p>
      <h2>{guide.guideName}</h2>
      <p>{guide.message}</p>
      <p className="guide-lives">Hearts remaining: {livesRemaining}</p>
    </section>
  );
}

export default RoomPlayScreen;
