import {
  type ChangeEvent,
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  prepareStudentUploadHandoff,
  type StudentUploadHandoff,
} from "./features/studentUpload/studentUploadHandoff";
import { generateRoomsFromNotes } from "./features/ai-generation/generateRoomsFromNotes";
import { saveGrounding } from "./features/notes/noteGrounding";
import {
  RoomPlayScreen,
  parseGeneratedRoomsJson,
  type GeneratedRoom,
  type RoomResultStats,
} from "./shared";
import mockGeneratedRooms from "./shared/mockGeneratedRooms.json";

type AppRoom = GeneratedRoom & {
  id: string;
  roomId: string | number;
  theme: string;
  subject: string;
  chapter: string | number;
  topic: string;
  storyIntro: string;
};

type EnvironmentId = "chemistry" | "math" | "physics" | "history" | "generated";

type EnvironmentCampaign = {
  id: EnvironmentId;
  title: string;
  chamberName: string;
  subject: string;
  description: string;
  sourceLabel: string;
  accent: string;
  roman: string;
  icon: string;
  roomStyle: string;
  aestheticPrompt: string;
  rooms: AppRoom[];
};

type AvatarPreview = {
  imagePath: string;
  altText: string;
  name: string;
  role: string;
};

type CampaignMessageVisual = AvatarPreview & {
  roomTheme?: string;
};

const fallbackRooms = mockGeneratedRooms as GeneratedRoom[];
const physicsExampleFileName = "generatedPhysicsRoomsOpenAIRetrySmall.json";

const styles: Record<string, CSSProperties> = {
  gameMain: {
    display: "block",
    width: "100%",
    minHeight: "100vh",
    margin: 0,
    padding: 0,
  },
  secondaryButton: {
    border: "1px solid rgba(169, 213, 216, 0.34)",
    borderRadius: "999px",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    color: "#ffffff",
    cursor: "pointer",
    fontSize: "0.9rem",
    fontWeight: 800,
    lineHeight: 1,
    padding: "11px 14px",
  },
};

function readText(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim().length > 0
    ? value
    : fallback;
}

function normalizeRoom(room: GeneratedRoom, index: number): AppRoom {
  const roomId = room.roomId ?? room.id ?? `room-${index + 1}`;
  const topic = readText(room.topic ?? room.title ?? room.name, `Room ${index + 1}`);

  return {
    ...room,
    id: String(room.id ?? roomId),
    roomId,
    theme: readText(room.theme, "Mystery Room"),
    subject: readText(room.subject, "General"),
    chapter: room.chapter ?? "Unassigned",
    topic,
    storyIntro: readText(
      room.storyIntro ?? room.intro ?? room.description,
      "Search the room, solve the discovered obstacles, and escape.",
    ),
  };
}

function dedupeRoomsById(roomsToDedupe: GeneratedRoom[]): GeneratedRoom[] {
  const seenIds = new Set<string>();

  return roomsToDedupe.filter((room, index) => {
    const roomId = String(room.roomId ?? room.id ?? `room-${index + 1}`);

    if (seenIds.has(roomId)) {
      return false;
    }

    seenIds.add(roomId);
    return true;
  });
}

function getRoomQuestionCount(room: GeneratedRoom): number {
  return (room.levels ?? []).reduce(
    (totalQuestions, level) => totalQuestions + (level.questions?.length ?? 0),
    0,
  );
}

function getCampaignQuestionCount(campaign: EnvironmentCampaign): number {
  return campaign.rooms.reduce(
    (totalQuestions, room) => totalQuestions + getRoomQuestionCount(room),
    0,
  );
}

function getRoomAvatarPreview(room?: AppRoom): AvatarPreview | null {
  const imagePath = readText(room?.npc?.avatarImagePath, "");

  if (!imagePath) {
    return null;
  }

  return {
    imagePath,
    altText: readText(room?.npc?.avatarAltText, ""),
    name: readText(room?.npc?.name, "Room Guide"),
    role: readText(room?.npc?.role, "Study Guide"),
  };
}

function getCampaignAvatarPreview(campaign: EnvironmentCampaign): AvatarPreview[] {
  const seenPaths = new Set<string>();
  const previews: AvatarPreview[] = [];

  for (const room of campaign.rooms) {
    const preview = getRoomAvatarPreview(room);

    if (!preview || seenPaths.has(preview.imagePath)) {
      continue;
    }

    seenPaths.add(preview.imagePath);
    previews.push(preview);

    if (previews.length >= 3) {
      break;
    }
  }

  return previews;
}

function getRoomNpcVisual(room?: AppRoom): CampaignMessageVisual | undefined {
  const preview = getRoomAvatarPreview(room);

  if (!preview) {
    return undefined;
  }

  return {
    ...preview,
    roomTheme: room?.theme,
  };
}

function getCampaignNpcVisual(campaign: EnvironmentCampaign): CampaignMessageVisual | undefined {
  return getRoomNpcVisual(campaign.rooms.find((room) => getRoomAvatarPreview(room)));
}

function getMockRoomBySubject(subject: string): AppRoom[] {
  return fallbackRooms
    .filter((room) => room.subject?.toLocaleLowerCase() === subject)
    .map(normalizeRoom);
}

function withEnvironmentAesthetic(room: AppRoom, campaign: Omit<EnvironmentCampaign, "rooms">): AppRoom {
  return {
    ...room,
    theme: readText(room.theme, campaign.chamberName),
    roomStyle: readText(room.roomStyle, campaign.roomStyle),
    aestheticPrompt: readText(
      room.aestheticPrompt ?? room.imagePrompt,
      campaign.aestheticPrompt,
    ),
  };
}

function createCampaigns(physicsRooms: AppRoom[], generatedRooms: AppRoom[]): EnvironmentCampaign[] {
  const baseCampaigns: Array<Omit<EnvironmentCampaign, "rooms"> & { rooms: AppRoom[] }> = [
    ...(generatedRooms.length > 0
      ? [
          {
            id: "generated" as const,
            title: "Generated Notes Environment",
            chamberName: "Your Generated Escape",
            subject: readText(generatedRooms[0]?.subject, "Uploaded Notes"),
            description: "Play the escape rooms generated from your uploaded notes.",
            sourceLabel: "Uploaded notes generator",
            accent: "#b6ff8f",
            roman: "★",
            icon: "✦",
            roomStyle: inferCampaignRoomStyle(generatedRooms[0]),
            aestheticPrompt: readText(
              generatedRooms[0]?.aestheticPrompt ?? generatedRooms[0]?.imagePrompt,
              "A custom escape room generated from uploaded study notes.",
            ),
            rooms: generatedRooms,
          },
        ]
      : []),
    {
      id: "history",
      title: "History Environment",
      chamberName: "The Archive",
      subject: "History",
      description: "Decode timelines and source clues.",
      sourceLabel: "mockGeneratedRooms.json",
      accent: "#4ecdc4",
      roman: "I",
      icon: "📜",
      roomStyle: "history-archive",
      aestheticPrompt:
        "Dusty archive chamber with map drawers, evidence boards, brass reading lamps, parchment fragments, and hidden source-analysis compartments.",
      rooms: getMockRoomBySubject("history"),
    },
    {
      id: "chemistry",
      title: "Chemistry Environment",
      chamberName: "The Laboratory",
      subject: "Chemistry",
      description: "Balance reactions and unlock the lab.",
      sourceLabel: "mockGeneratedRooms.json",
      accent: "#64aee8",
      roman: "II",
      icon: "⚗️",
      roomStyle: "chemistry-lab",
      aestheticPrompt:
        "Clean modern chemistry lab with white and cool gray surfaces, stainless steel benches, glassware, reagent shelves, cabinets, pH meter, litmus tray, burette stand, safety labels, and soft blue accent lighting.",
      rooms: getMockRoomBySubject("chemistry"),
    },
    {
      id: "physics",
      title: "Physics Environment",
      chamberName: "The Observatory",
      subject: "Physics",
      description: "Trace forces, fields, and motion.",
      sourceLabel: physicsExampleFileName,
      accent: "#75fff0",
      roman: "III",
      icon: "🔭",
      roomStyle: "antigravity-space-lab",
      aestheticPrompt:
        "Antigravity observatory space lab with floating apparatus, orbital controls, reactor panels, circuit bays, lens arrays, and starfield windows.",
      rooms: physicsRooms,
    },
    {
      id: "math",
      title: "Math Environment",
      chamberName: "The Vault",
      subject: "Mathematics",
      description: "Crack patterns, numbers, and locks.",
      sourceLabel: "mockGeneratedRooms.json",
      accent: "#f2b84b",
      roman: "IV",
      icon: "🔐",
      roomStyle: "math-vault",
      aestheticPrompt:
        "Ornate mathematical vault with brass dial locks, geometric light paths, safe mechanisms, number panels, and cipher drawers.",
      rooms: getMockRoomBySubject("mathematics"),
    },
  ];

  return baseCampaigns.map((campaign) => ({
    ...campaign,
    rooms: campaign.rooms.map((room) => withEnvironmentAesthetic(room, campaign)),
  }));
}

function inferCampaignRoomStyle(room?: AppRoom): string {
  const haystack = `${room?.subject ?? ""} ${room?.theme ?? ""} ${room?.topic ?? ""}`.toLowerCase();

  if (haystack.includes("physics") || haystack.includes("orbit") || haystack.includes("space")) {
    return "antigravity-space-lab";
  }
  if (haystack.includes("chem")) {
    return "chemistry-lab";
  }
  if (haystack.includes("history") || haystack.includes("archive")) {
    return "history-archive";
  }
  if (haystack.includes("math") || haystack.includes("vault")) {
    return "math-vault";
  }

  return "adaptive-escape-room";
}

export default function App() {
  const [physicsRooms, setPhysicsRooms] = useState<AppRoom[]>([]);
  const [physicsLoadStatus, setPhysicsLoadStatus] = useState<string>(
    "Loading Physics campaign...",
  );
  const [generatedRooms, setGeneratedRooms] = useState<AppRoom[]>([]);
  const [generationStatus, setGenerationStatus] = useState<string | null>(null);
  const [selectedCampaign, setSelectedCampaign] =
    useState<EnvironmentCampaign | null>(null);
  const [uploadHandoff, setUploadHandoff] =
    useState<StudentUploadHandoff | null>(null);
  const [landingScreen, setLandingScreen] =
    useState<"title" | "instructions" | "upload" | "generation" | "rooms">("title");
  const [welcomeCampaign, setWelcomeCampaign] =
    useState<EnvironmentCampaign | null>(null);

  const loadPhysicsExampleRooms = useCallback(async () => {
    try {
      const response = await fetch(`/${physicsExampleFileName}`);

      if (!response.ok) {
        throw new Error(`Unable to load ${physicsExampleFileName}.`);
      }

      const generatedRooms = dedupeRoomsById(
        parseGeneratedRoomsJson(await response.text()),
      ).map(normalizeRoom);

      setPhysicsRooms(generatedRooms);
      setPhysicsLoadStatus(
        `Physics campaign ready: ${generatedRooms.length} rooms, ${generatedRooms.reduce(
          (totalQuestions, room) => totalQuestions + getRoomQuestionCount(room),
          0,
        )} generated questions.`,
      );
    } catch (error) {
      setPhysicsLoadStatus(
        error instanceof Error
          ? error.message
          : "Unable to load built-in Physics campaign.",
      );
    }
  }, []);

  useEffect(() => {
    loadPhysicsExampleRooms();
  }, [loadPhysicsExampleRooms]);

  const campaigns = useMemo(
    () => createCampaigns(physicsRooms, generatedRooms),
    [generatedRooms, physicsRooms],
  );

  const handleSelectCampaign = useCallback((campaign: EnvironmentCampaign) => {
    if (campaign.rooms.length === 0) {
      return;
    }

    setWelcomeCampaign(campaign);
    window.setTimeout(() => {
      setSelectedCampaign(campaign);
      setWelcomeCampaign(null);
    }, 1_450);
  }, []);

  const handleUploadReady = useCallback((handoff: StudentUploadHandoff) => {
    saveGrounding(handoff.grounding);
    setUploadHandoff(handoff);
    setGeneratedRooms([]);
    setGenerationStatus(null);
    setLandingScreen("generation");
  }, []);

  const handleGeneratedRoomsReady = useCallback((rooms: GeneratedRoom[], status: string) => {
    const normalizedRooms = dedupeRoomsById(rooms).map(normalizeRoom);

    setGeneratedRooms(normalizedRooms);
    setGenerationStatus(status);
    setLandingScreen("rooms");
  }, []);

  const handleReturnToDashboard = useCallback(() => {
    setSelectedCampaign(null);
    setWelcomeCampaign(null);
    setLandingScreen("rooms");
  }, []);

  return (
    <div
      className={
        selectedCampaign
          ? `app-shell is-playing is-${selectedCampaign.id}-campaign`
          : "app-shell"
      }
    >
      <main
        style={selectedCampaign ? styles.gameMain : undefined}
        className="app-main"
      >
        {selectedCampaign ? (
          <CampaignPlayScreen
            campaign={selectedCampaign}
            onExit={handleReturnToDashboard}
          />
        ) : (
          <LandingExperience
            screen={landingScreen}
            physicsLoadStatus={physicsLoadStatus}
            uploadHandoff={uploadHandoff}
            generationStatus={generationStatus}
            welcomeCampaign={welcomeCampaign}
            onScreenChange={setLandingScreen}
            onUploadReady={handleUploadReady}
            onGeneratedRoomsReady={handleGeneratedRoomsReady}
            onClearUpload={() => {
              setUploadHandoff(null);
              setGeneratedRooms([]);
              setGenerationStatus(null);
              setLandingScreen("upload");
            }}
          >
            <EnvironmentSelection
              campaigns={campaigns}
              onSelectCampaign={handleSelectCampaign}
            />
          </LandingExperience>
        )}
      </main>
    </div>
  );
}

function LandingExperience({
  screen,
  physicsLoadStatus,
  uploadHandoff,
  generationStatus,
  welcomeCampaign,
  children,
  onScreenChange,
  onUploadReady,
  onGeneratedRoomsReady,
  onClearUpload,
}: {
  screen: "title" | "instructions" | "upload" | "generation" | "rooms";
  physicsLoadStatus: string;
  uploadHandoff: StudentUploadHandoff | null;
  generationStatus: string | null;
  welcomeCampaign: EnvironmentCampaign | null;
  children: ReactNode;
  onScreenChange: (screen: "title" | "instructions" | "upload" | "generation" | "rooms") => void;
  onUploadReady: (handoff: StudentUploadHandoff) => void;
  onGeneratedRoomsReady: (rooms: GeneratedRoom[], status: string) => void;
  onClearUpload: () => void;
}) {
  return (
    <div className="landing-experience">
      <StarfieldCanvas />
      <div className="center-glow" />
      <div className="vignette" />

      <section className={`screen title-screen${screen === "title" ? " active" : ""}`}>
        <div className="screen-inner">
          <div className="title-orbit-field" aria-hidden="true">
            <span className="orbit-oval oval-one" />
            <span className="orbit-oval oval-two" />
            <span className="orbit-oval oval-three" />
            <span className="orbit-oval oval-four" />
            <span className="orbit-oval oval-five" />
          </div>
          <div className="pulse-ring one" />
          <div className="pulse-ring two" />
          <div className="eyebrow">Welcome to</div>
          <h1 className="title">Escape Studying</h1>
          <div className="divider" />
          <div className="tagline">Can you solve the mystery?</div>
          <button
            className="primary-btn"
            type="button"
            onClick={() => onScreenChange("instructions")}
          >
            Begin
          </button>
        </div>
      </section>

      <section className={`screen${screen === "instructions" ? " active" : ""}`}>
        <div className="screen-inner panel instructions-panel">
          <CornerSet />
          <h2>the most Novel Escape Studying</h2>
          <p className="instructions-copy">
            Escapism is underrated. Studying is overrated. SO why not have a fusion of both?
          </p>
          <button
            className="primary-btn"
            type="button"
            onClick={() => onScreenChange("upload")}
          >
            Next
          </button>
        </div>
      </section>

      <section className={`screen${screen === "upload" ? " active" : ""}`}>
        <UploadNotesStep
          onBack={() => onScreenChange("instructions")}
          onSkip={() => onScreenChange("rooms")}
          onUploadReady={onUploadReady}
        />
      </section>

      <section className={`screen${screen === "generation" ? " active" : ""}`}>
        {uploadHandoff ? (
          <RoomGenerationStep
            handoff={uploadHandoff}
            onBack={onClearUpload}
            onGeneratedRoomsReady={onGeneratedRoomsReady}
            onStart={() => onScreenChange("rooms")}
          />
        ) : null}
      </section>

      <section className={`screen${screen === "rooms" ? " active" : ""}`}>
        <div className="screen-inner room-selection">
          <h2>Select Your Room</h2>
          <div className="subheading">Four chambers await · Choose wisely</div>
          <p className="landing-status">{physicsLoadStatus}</p>
          {generationStatus ? <p className="landing-status">{generationStatus}</p> : null}
          {children}
        </div>
      </section>

      {welcomeCampaign ? (
        <section className="welcome-chamber active" aria-live="assertive">
          <div className="screen-inner">
            <div className="eyebrow">Welcome to</div>
            <h1 className="title">{welcomeCampaign.chamberName}</h1>
            <div className="divider" />
            <div className="tagline">{welcomeCampaign.description}</div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function CornerSet() {
  return (
    <>
      <span className="corner tl" />
      <span className="corner tr" />
      <span className="corner bl" />
      <span className="corner br" />
    </>
  );
}

function StarfieldCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return undefined;
    }

    const ctx = canvas.getContext("2d");

    if (!ctx) {
      return undefined;
    }

    const drawingCanvas = canvas;
    const context = ctx;

    type Star = {
      x: number;
      y: number;
      size: number;
      alpha: number;
      twinkleOffset: number;
      speed: number;
    };
    type Particle = {
      x: number;
      y: number;
      radius: number;
      speed: number;
      drift: number;
      color: string;
      alpha: number;
    };
    const stars: Star[] = [];
    const particles: Particle[] = [];
    let animationFrame = 0;

    function randomBetween(min: number, max: number) {
      return Math.random() * (max - min) + min;
    }

    function resizeCanvas() {
      const ratio = window.devicePixelRatio || 1;

      drawingCanvas.width = window.innerWidth * ratio;
      drawingCanvas.height = window.innerHeight * ratio;
      drawingCanvas.style.width = `${window.innerWidth}px`;
      drawingCanvas.style.height = `${window.innerHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function createStars() {
      stars.length = 0;
      for (let i = 0; i < 180; i += 1) {
        stars.push({
          x: Math.random() * window.innerWidth,
          y: Math.random() * window.innerHeight,
          size: Math.random() * 1.2,
          alpha: randomBetween(0.15, 0.7),
          twinkleOffset: Math.random() * Math.PI * 2,
          speed: randomBetween(0.12, 0.5),
        });
      }
    }

    function resetParticle(particle: Particle) {
      particle.x = Math.random() * window.innerWidth;
      particle.y = window.innerHeight + randomBetween(6, 48);
      particle.radius = randomBetween(1.1, 2.8);
      particle.speed = randomBetween(0.18, 0.65);
      particle.drift = randomBetween(-0.18, 0.18);
      particle.color = Math.random() > 0.5 ? "232, 201, 122" : "78, 205, 196";
      particle.alpha = randomBetween(0.16, 0.4);
    }

    function createParticles() {
      particles.length = 0;
      for (let i = 0; i < 18; i += 1) {
        const particle = {
          x: 0,
          y: 0,
          radius: 0,
          speed: 0,
          drift: 0,
          color: "78, 205, 196",
          alpha: 0.25,
        };

        resetParticle(particle);
        particle.y = Math.random() * window.innerHeight;
        particles.push(particle);
      }
    }

    function draw(time: number) {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);

      stars.forEach((star) => {
        const twinkle = Math.sin(time * 0.0015 * star.speed + star.twinkleOffset) * 0.22;
        context.beginPath();
        context.fillStyle = `rgba(205, 225, 255, ${Math.max(0.08, star.alpha + twinkle)})`;
        context.arc(star.x, star.y, Math.max(0.1, star.size), 0, Math.PI * 2);
        context.fill();
      });

      particles.forEach((particle) => {
        particle.y -= particle.speed;
        particle.x += particle.drift;

        if (particle.y < -12 || particle.x < -20 || particle.x > window.innerWidth + 20) {
          resetParticle(particle);
        }

        context.beginPath();
        context.fillStyle = `rgba(${particle.color}, ${particle.alpha})`;
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fill();
      });

      animationFrame = requestAnimationFrame(draw);
    }

    function handleResize() {
      resizeCanvas();
      createStars();
      createParticles();
    }

    resizeCanvas();
    createStars();
    createParticles();
    animationFrame = requestAnimationFrame(draw);
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(animationFrame);
    };
  }, []);

  return <canvas ref={canvasRef} className="starfield" aria-hidden="true" />;
}

function UploadNotesStep({
  onBack,
  onSkip,
  onUploadReady,
}: {
  onBack: () => void;
  onSkip: () => void;
  onUploadReady: (handoff: StudentUploadHandoff) => void;
}) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<string>("Select one or more PDF note files.");
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter(
      (file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"),
    );

    setSelectedFiles(files);
    setError(null);
    setStatus(
      files.length > 0
        ? `${files.length} PDF${files.length === 1 ? "" : "s"} selected.`
        : "Select one or more PDF note files.",
    );
  }, []);

  const handlePrepareUpload = useCallback(async () => {
    if (selectedFiles.length === 0) {
      setError("Upload at least one PDF.");
      return;
    }

    setIsProcessing(true);
    setError(null);
    setStatus("Extracting notes from PDF...");

    try {
      const handoff = await prepareStudentUploadHandoff(selectedFiles, {
        mode: "same-subject",
        query: selectedFiles.map((file) => file.name.replace(/\.pdf$/i, "")).join(" "),
        roomNoteCount: 4,
      });

      setStatus(
        `Ready: ${handoff.importedNotes.length} chunks extracted, ${handoff.payload.selectedNotes.length} selected for generation.`,
      );
      onUploadReady(handoff);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Unable to extract notes from these PDFs.",
      );
      setStatus("Upload could not be prepared.");
    } finally {
      setIsProcessing(false);
    }
  }, [onUploadReady, selectedFiles]);

  return (
    <div className="screen-inner panel upload-panel">
      <CornerSet />
      <div className="panel-label">Upload Notes</div>
      <h2>Upload Notes</h2>
      <p className="instructions-copy">
        Upload your study notes before choosing a room. The app extracts
        selectable PDF text into the selected-notes JSON handoff for room
        generation. If you do not have notes ready, continue with the built-in
        demo rooms.
      </p>

      <label className="upload-dropzone">
        <input
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={handleFileChange}
        />
        <span>Choose PDF notes</span>
        <strong>
          {selectedFiles.length > 0
            ? selectedFiles.map((file) => file.name).join(", ")
            : "Multiple PDFs supported"}
        </strong>
      </label>

      <p className="upload-status" role="status">{status}</p>
      {error ? <p className="upload-error" role="alert">{error}</p> : null}

      <div className="step-actions">
        <button className="outline-btn" type="button" onClick={onBack}>
          Back
        </button>
        <button className="outline-btn" type="button" onClick={onSkip}>
          Use Built-In Rooms
        </button>
        <button
          className="primary-btn"
          type="button"
          disabled={isProcessing || selectedFiles.length === 0}
          onClick={handlePrepareUpload}
        >
          {isProcessing ? "Extracting..." : "Prepare Generation"}
        </button>
      </div>
    </div>
  );
}

function RoomGenerationStep({
  handoff,
  onBack,
  onGeneratedRoomsReady,
  onStart,
}: {
  handoff: StudentUploadHandoff;
  onBack: () => void;
  onGeneratedRoomsReady: (rooms: GeneratedRoom[], status: string) => void;
  onStart: () => void;
}) {
  const selectedNotes = handoff.payload.selectedNotes;
  const sourceNames = [
    ...new Set(Object.values(handoff.grounding).map((item) => item.sourceName)),
  ];
  const [status, setStatus] = useState<string>(
    "Ready to generate a playable escape-room campaign from these notes.",
  );
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerateRooms = useCallback(async () => {
    setIsGenerating(true);
    setError(null);
    setStatus("Generating rooms, maps, questions, narration, and NPC dialogue...");

    try {
      const result = await generateRoomsFromNotes(handoff.payload, {
        detailLevel: "compact-openai",
        maxRooms: 4,
        maxLevelsPerRoom: 8,
        maxQuestionsPerLevel: 5,
        maxQuestionSlotsPerRoom: 24,
      });
      const questionCount = result.rooms.reduce(
        (totalQuestions, room) => totalQuestions + getRoomQuestionCount(room),
        0,
      );
      const sourceLabel =
        result.source === "openai"
          ? "OpenAI"
          : "deterministic local fallback";
      const message = `Generated ${result.rooms.length} playable room${
        result.rooms.length === 1 ? "" : "s"
      } with ${questionCount} concept questions using ${sourceLabel}.`;

      setStatus(message);
      onGeneratedRoomsReady(result.rooms, message);
    } catch (generationError) {
      const message =
        generationError instanceof Error
          ? generationError.message
          : "Unable to generate rooms from these notes.";

      setError(message);
      setStatus("Generation could not be completed.");
    } finally {
      setIsGenerating(false);
    }
  }, [handoff.payload, onGeneratedRoomsReady]);

  return (
    <div className="screen-inner panel upload-panel generation-panel">
      <CornerSet />
      <div className="panel-label">Room Generation</div>
      <h2>Room Generation</h2>
      <p className="instructions-copy">
        Notes are ready. Generate a playable campaign with room maps,
        dynamic levels, concept questions, ElevenLabs-ready narration, and
        subject-matched NPC avatars.
      </p>

      <dl className="handoff-stats">
        <div>
          <dt>Imported chunks</dt>
          <dd>{handoff.importedNotes.length}</dd>
        </div>
        <div>
          <dt>Selected chunks</dt>
          <dd>{selectedNotes.length}</dd>
        </div>
        <div>
          <dt>Mode</dt>
          <dd>{handoff.payload.mode}</dd>
        </div>
        <div>
          <dt>Sources</dt>
          <dd>{sourceNames.length || 1}</dd>
        </div>
      </dl>

      <ul className="selected-note-list" aria-label="Selected note chunks">
        {selectedNotes.map((note) => (
          <li key={note.id}>
            <strong>{note.topic}</strong>
            <span>{note.subject} / {note.chapter} / {note.difficulty}</span>
          </li>
        ))}
      </ul>

      {handoff.payload.roomPlanHints && handoff.payload.roomPlanHints.length > 0 ? (
        <section className="room-plan-preview" aria-label="Generated room plan hints">
          <h3>Immersive Room Plan Hints</h3>
          {handoff.payload.roomPlanHints.slice(0, 2).map((hint) => (
            <article key={hint.noteId}>
              <strong>{hint.environmentConcept}</strong>
              <span>{hint.clueObjectIdeas.slice(0, 4).join(", ")}</span>
            </article>
          ))}
        </section>
      ) : null}

      <p className="upload-status" role="status">{status}</p>
      {error ? <p className="upload-error" role="alert">{error}</p> : null}

      <div className="step-actions">
        <button className="outline-btn" type="button" onClick={onBack}>
          Back to Upload
        </button>
        <button
          className="outline-btn"
          type="button"
          onClick={() => downloadSelectedNotesPayload(handoff)}
        >
          Export JSON
        </button>
        <button className="outline-btn" type="button" onClick={onStart}>
          Use Built-In Rooms
        </button>
        <button
          className="primary-btn"
          type="button"
          disabled={isGenerating}
          onClick={handleGenerateRooms}
        >
          {isGenerating ? "Generating..." : "Generate Playable Rooms"}
        </button>
      </div>
    </div>
  );
}

function downloadSelectedNotesPayload(handoff: StudentUploadHandoff) {
  const blob = new Blob([JSON.stringify(handoff.payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "selected-notes.json";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function EnvironmentSelection({
  campaigns,
  onSelectCampaign,
}: {
  campaigns: EnvironmentCampaign[];
  onSelectCampaign: (campaign: EnvironmentCampaign) => void;
}) {
  return (
    <div className="room-map" aria-label="Environment chambers">
      <svg className="map-path" viewBox="0 0 920 620" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="routeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4ecdc4" />
            <stop offset="50%" stopColor="#e8c97a" />
            <stop offset="100%" stopColor="#4ecdc4" />
          </linearGradient>
        </defs>
        <path
          className="path-glow"
          d="M 120 80 C 304 54, 430 322, 248 320 S 504 80, 632 80 S 850 248, 800 320"
        />
        <path
          className="path-main"
          d="M 120 80 C 304 54, 430 322, 248 320 S 504 80, 632 80 S 850 248, 800 320"
        />
      </svg>

      {campaigns.map((campaign, index) => {
          const roomCount = campaign.rooms.length;
          const isDisabled = roomCount === 0;
          const nodeClass = `map-node node-${index + 1}`;
          const avatarPreviews = getCampaignAvatarPreview(campaign);

          return (
            <div
              key={campaign.id}
              className={nodeClass}
              style={{ "--room-accent": campaign.accent } as CSSProperties}
            >
              <button
                className="room-card"
                type="button"
                disabled={isDisabled}
                onClick={() => onSelectCampaign(campaign)}
              >
                <div className="room-orbit">
                  <span className="roman">{campaign.roman}</span>
                  {avatarPreviews.length > 0 ? (
                    <span className="room-avatar-stack" aria-hidden="true">
                      {avatarPreviews.map((avatar) => (
                        <img
                          key={avatar.imagePath}
                          src={avatar.imagePath}
                          alt=""
                        />
                      ))}
                    </span>
                  ) : (
                    <span className="room-icon" aria-hidden="true">{campaign.icon}</span>
                  )}
                </div>
                <div className="room-meta">
                  <span className="room-name">{campaign.chamberName}</span>
                  <span className="room-desc">
                    {isDisabled ? "Loading this chamber..." : campaign.description}
                  </span>
                </div>
              </button>
            </div>
          );
        })}
    </div>
  );
}

function CampaignPlayScreen({
  campaign,
  onExit,
}: {
  campaign: EnvironmentCampaign;
  onExit: () => void;
}) {
  const [currentRoomIndex, setCurrentRoomIndex] = useState(0);
  const [completedRoomResults, setCompletedRoomResults] = useState<RoomResultStats[]>([]);
  const [latestRoomResult, setLatestRoomResult] = useState<RoomResultStats | null>(null);
  const [completedRoom, setCompletedRoom] = useState<AppRoom | null>(null);
  const [campaignStartedAt] = useState(() => Date.now());
  const currentRoom = campaign.rooms[currentRoomIndex];
  const totalRooms = campaign.rooms.length;
  const currentRoomNumber = currentRoomIndex + 1;
  const isLastRoom = currentRoomIndex >= totalRooms - 1;

  const handleRoomFinished = useCallback(
    (roomResult: RoomResultStats) => {
      if (roomResult.status !== "completed") {
        return;
      }

      setCompletedRoomResults((results) => [...results, roomResult]);
      setLatestRoomResult(roomResult);
      setCompletedRoom(currentRoom);
    },
    [currentRoom],
  );

  const handleContinueToNextRoom = useCallback(() => {
    setLatestRoomResult(null);
    setCompletedRoom(null);
    setCurrentRoomIndex((roomIndex) =>
      Math.min(roomIndex + 1, campaign.rooms.length - 1),
    );
  }, [campaign.rooms.length]);

  if (!currentRoom) {
    return (
      <CampaignFrame
        campaign={campaign}
        onExit={onExit}
        roomProgressLabel="No rooms"
      >
        <CampaignMessage
          title="Environment unavailable"
          body="This environment does not have any playable rooms yet."
          actionLabel="Back to environments"
          onAction={onExit}
        />
      </CampaignFrame>
    );
  }

  if (latestRoomResult && completedRoom && isLastRoom) {
    return (
      <CampaignFrame
        campaign={campaign}
        onExit={onExit}
        roomProgressLabel={`${totalRooms}/${totalRooms} rooms`}
      >
        <CampaignCompleteScreen
          campaign={campaign}
          roomResults={completedRoomResults}
          elapsedSeconds={Math.floor((Date.now() - campaignStartedAt) / 1000)}
          onExit={onExit}
        />
      </CampaignFrame>
    );
  }

  if (latestRoomResult && completedRoom) {
    const nextRoom = campaign.rooms[currentRoomIndex + 1];

    return (
      <CampaignFrame
        campaign={campaign}
        onExit={onExit}
        roomProgressLabel={`Room ${currentRoomNumber}/${totalRooms}`}
      >
        <RoomTransitionScreen
          completedRoom={completedRoom}
          nextRoom={nextRoom}
          roomResult={latestRoomResult}
          onContinue={handleContinueToNextRoom}
        />
      </CampaignFrame>
    );
  }

  return (
      <CampaignFrame
        campaign={campaign}
        onExit={onExit}
        roomProgressLabel={`Room ${currentRoomNumber}/${totalRooms}`}
      >
        <RoomPlayScreen
        key={`${campaign.id}:${String(currentRoom.id)}:${currentRoomIndex}`}
        room={currentRoom}
        onAttemptFinished={handleRoomFinished}
      />
    </CampaignFrame>
  );
}

function CampaignFrame({
  campaign,
  roomProgressLabel,
  children,
  onExit,
}: {
  campaign: EnvironmentCampaign;
  roomProgressLabel: string;
  children: ReactNode;
  onExit: () => void;
}) {
  return (
    <>
      <div className="game-topbar">
        <button type="button" style={styles.secondaryButton} onClick={onExit}>
          Choose environment
        </button>
        <span>Environment: {campaign.subject}</span>
        <span>{roomProgressLabel}</span>
      </div>
      {children}
    </>
  );
}

function RoomTransitionScreen({
  completedRoom,
  nextRoom,
  roomResult,
  onContinue,
}: {
  completedRoom: AppRoom;
  nextRoom: AppRoom;
  roomResult: RoomResultStats;
  onContinue: () => void;
}) {
  return (
    <CampaignMessage
      title={`${completedRoom.topic} cleared`}
      body={`You collected ${formatInventory(roomResult.inventory)} and opened the route to ${nextRoom.topic}. Lives will reset for the next room.`}
      actionLabel="Continue to Next Room"
      onAction={onContinue}
      visual={getRoomNpcVisual(nextRoom)}
      stats={[
        ["Completed room", completedRoom.theme],
        ["Next room", nextRoom.theme],
        ["Guide calls", String(roomResult.guideCallsUsed)],
        ["Time", formatTimer(roomResult.timeTakenSeconds)],
      ]}
    />
  );
}

function CampaignCompleteScreen({
  campaign,
  roomResults,
  elapsedSeconds,
  onExit,
}: {
  campaign: EnvironmentCampaign;
  roomResults: RoomResultStats[];
  elapsedSeconds: number;
  onExit: () => void;
}) {
  const inventory = roomResults.flatMap((result) => result.inventory);
  const guideCalls = roomResults.reduce(
    (totalCalls, result) => totalCalls + result.guideCallsUsed,
    0,
  );

  return (
    <CampaignMessage
      title={`${campaign.subject} campaign completed`}
      body={`You cleared ${roomResults.length}/${campaign.rooms.length} rooms and solved the generated escape path.`}
      actionLabel="Back to environments"
      onAction={onExit}
      visual={getCampaignNpcVisual(campaign)}
      stats={[
        ["Rooms cleared", `${roomResults.length}/${campaign.rooms.length}`],
        ["Question bank", String(getCampaignQuestionCount(campaign))],
        ["Guide calls", String(guideCalls)],
        ["Campaign time", formatTimer(elapsedSeconds)],
        ["Inventory", formatInventory(inventory)],
      ]}
    />
  );
}

function CampaignMessage({
  title,
  body,
  actionLabel,
  visual,
  stats = [],
  onAction,
}: {
  title: string;
  body: string;
  actionLabel: string;
  visual?: CampaignMessageVisual;
  stats?: [string, string][];
  onAction: () => void;
}) {
  return (
    <main className="campaign-message" aria-labelledby="campaign-message-title">
      <section>
        {visual ? (
          <div className="campaign-message-visual">
            <img src={visual.imagePath} alt={visual.altText} />
            <div>
              <span>{visual.role}</span>
              <strong>{visual.name}</strong>
              {visual.roomTheme ? <small>{visual.roomTheme}</small> : null}
            </div>
          </div>
        ) : null}
        <p>Campaign progress</p>
        <h1 id="campaign-message-title">{title}</h1>
        <p>{body}</p>
        {stats.length > 0 ? (
          <dl>
            {stats.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <button type="button" onClick={onAction}>
          {actionLabel}
        </button>
      </section>
    </main>
  );
}

function formatInventory(inventory: string[]): string {
  return inventory.length > 0 ? inventory.join(", ") : "no inventory items";
}

function formatTimer(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
