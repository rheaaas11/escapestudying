import type { GeneratedRoom } from "./generatedRoom";

export type RoomTemplateId =
  | "mutant-lab"
  | "dungeon-puzzle"
  | "antigravity-space-lab"
  | "chemistry-lab"
  | "math-vault"
  | "history-archive"
  | "biology-greenhouse"
  | "library"
  | "classroom"
  | "museum"
  | "office";

export type RoomPalette = {
  floor: string;
  wall: string;
  accent: string;
  accentAlt: string;
  furniture: string;
  metal: string;
  glow: string;
  surface?: string;
  glass?: string;
  warning?: string;
  success?: string;
};

export type RoomObjectSlot = {
  id: "entry" | "puzzle" | "guide" | "reward" | "exit" | "clue";
  label: string;
  position: [number, number, number];
  scale: [number, number, number];
  colorRole: keyof RoomPalette;
};

export type RoomTemplate = {
  id: RoomTemplateId;
  name: string;
  mood: string;
  palette: RoomPalette;
  slots: RoomObjectSlot[];
};

const baseSlots: RoomObjectSlot[] = [
  {
    id: "entry",
    label: "Entry Lock",
    position: [-3.55, 1, -2.45],
    scale: [0.88, 1.25, 0.22],
    colorRole: "metal",
  },
  {
    id: "puzzle",
    label: "Level Lock",
    position: [-2.8, 1.15, -4.2],
    scale: [1.05, 1.7, 0.24],
    colorRole: "accent",
  },
  {
    id: "guide",
    label: "AI Guide Console",
    position: [2.85, 0.85, -3.5],
    scale: [1.1, 1.05, 0.42],
    colorRole: "glow",
  },
  {
    id: "reward",
    label: "Reward Cache",
    position: [-3.25, 0.45, -1.4],
    scale: [1.15, 0.62, 0.86],
    colorRole: "accentAlt",
  },
  {
    id: "exit",
    label: "Final Exit",
    position: [0, 1.45, -4.85],
    scale: [1.55, 2.55, 0.18],
    colorRole: "metal",
  },
  {
    id: "clue",
    label: "Room Clue",
    position: [0.15, 0.72, -2.15],
    scale: [1.05, 0.12, 0.72],
    colorRole: "furniture",
  },
];

export const roomTemplates: Record<RoomTemplateId, RoomTemplate> = {
  "mutant-lab": {
    id: "mutant-lab",
    name: "Mutant Lab",
    mood: "neon containment glass, specimen tanks, DNA keypads, biohazard gates",
    palette: {
      floor: "#263f44",
      wall: "#b8d6d2",
      accent: "#34d399",
      accentAlt: "#f2b84b",
      furniture: "#264d4d",
      metal: "#7a8f92",
      glow: "#75fff0",
    },
    slots: baseSlots,
  },
  "dungeon-puzzle": {
    id: "dungeon-puzzle",
    name: "Dungeon Puzzle",
    mood: "stone equation locks, number runes, grid floors, torchlit puzzle gates",
    palette: {
      floor: "#3d3f43",
      wall: "#6c665c",
      accent: "#d1a34e",
      accentAlt: "#9cc4ff",
      furniture: "#51483e",
      metal: "#96856f",
      glow: "#ffcf70",
    },
    slots: baseSlots,
  },
  "antigravity-space-lab": {
    id: "antigravity-space-lab",
    name: "Anti-Gravity Physics Station",
    mood: "curved moon-base walls, dark orbital glass, floating physics apparatus, holographic force diagrams",
    palette: {
      floor: "#111b25",
      wall: "#dce7ec",
      accent: "#61d8ff",
      accentAlt: "#9a7cff",
      furniture: "#182b3a",
      metal: "#8fa4b5",
      glow: "#8ff7ff",
      surface: "#f3f7fa",
      glass: "#16283a",
      success: "#78ffd4",
    },
    slots: baseSlots,
  },
  "chemistry-lab": {
    id: "chemistry-lab",
    name: "Chemistry Lab",
    mood: "clean white counters, stainless steel benches, glassware, reagent shelves, pH meters, litmus trays",
    palette: {
      floor: "#e7edf0",
      wall: "#f7fafb",
      accent: "#64aee8",
      accentAlt: "#7c5fb8",
      furniture: "#ffffff",
      metal: "#a8b1b8",
      glow: "#9fd3ff",
      surface: "#f4f7f8",
      glass: "#b9e6ff",
      warning: "#f5c84c",
      success: "#35a66a",
    },
    slots: baseSlots,
  },
  "math-vault": {
    id: "math-vault",
    name: "Math Vault",
    mood: "brass mechanisms, number panels, locked steel, geometric light",
    palette: {
      floor: "#3f454c",
      wall: "#28323b",
      accent: "#f2b84b",
      accentAlt: "#4da3ff",
      furniture: "#4f5963",
      metal: "#b8a46a",
      glow: "#f8df86",
    },
    slots: baseSlots,
  },
  "history-archive": {
    id: "history-archive",
    name: "History Archive",
    mood: "map drawers, evidence boards, warm lamps, archival shelves",
    palette: {
      floor: "#5b4a3d",
      wall: "#eadfcb",
      accent: "#8b4f39",
      accentAlt: "#3f6f78",
      furniture: "#6d5038",
      metal: "#9a907e",
      glow: "#ffd184",
    },
    slots: baseSlots,
  },
  "biology-greenhouse": {
    id: "biology-greenhouse",
    name: "Biology Greenhouse",
    mood: "glass panels, leaf shadows, specimen stations, humid green light",
    palette: {
      floor: "#40584a",
      wall: "#d5eadc",
      accent: "#2f8a53",
      accentAlt: "#e0b64f",
      furniture: "#d7caa8",
      metal: "#6b8e7a",
      glow: "#9dffbd",
    },
    slots: baseSlots,
  },
  library: {
    id: "library",
    name: "Library",
    mood: "bookcases, reading lamps, hidden drawers, paper clues",
    palette: {
      floor: "#574738",
      wall: "#d8cab0",
      accent: "#7c3f44",
      accentAlt: "#2f6175",
      furniture: "#6f4d35",
      metal: "#9b8a62",
      glow: "#ffc96b",
    },
    slots: baseSlots,
  },
  classroom: {
    id: "classroom",
    name: "Classroom",
    mood: "desks, board notes, project stations, locked supply cabinets",
    palette: {
      floor: "#61717b",
      wall: "#edf1e6",
      accent: "#2b7b83",
      accentAlt: "#d89b3d",
      furniture: "#c89a5d",
      metal: "#7a8b94",
      glow: "#8fd7ff",
    },
    slots: baseSlots,
  },
  museum: {
    id: "museum",
    name: "Museum",
    mood: "display cases, spotlights, artifacts, quiet polished floors",
    palette: {
      floor: "#4a5159",
      wall: "#efede4",
      accent: "#674f9f",
      accentAlt: "#c49b4c",
      furniture: "#383f45",
      metal: "#9aa0a6",
      glow: "#d9c6ff",
    },
    slots: baseSlots,
  },
  office: {
    id: "office",
    name: "Office",
    mood: "filing cabinets, desk terminals, glass boards, coded drawers",
    palette: {
      floor: "#454e58",
      wall: "#e2e7ea",
      accent: "#2f7088",
      accentAlt: "#c66b4f",
      furniture: "#8a684d",
      metal: "#86939d",
      glow: "#7ed7ff",
    },
    slots: baseSlots,
  },
};

export function resolveRoomTemplate(room: GeneratedRoom): RoomTemplate {
  const explicitTemplate = stringValue(room.templateId);
  if (explicitTemplate && explicitTemplate in roomTemplates) {
    return roomTemplates[explicitTemplate as RoomTemplateId];
  }

  const haystack = [
    room.roomId,
    room.id,
    room.theme,
    room.name,
    room.title,
    room.subject,
    room.topic,
    room.description,
    room.storyIntro,
  ]
    .map((value) => stringValue(value)?.toLocaleLowerCase())
    .filter(Boolean)
    .join(" ");

  if (
    haystack.includes("physics") ||
    haystack.includes("antigravity") ||
    haystack.includes("space") ||
    haystack.includes("orbit") ||
    haystack.includes("force") ||
    haystack.includes("circuit")
  ) {
    return roomTemplates["antigravity-space-lab"];
  }
  if (haystack.includes("mutant lab") || haystack.includes("mutant")) {
    return roomTemplates["mutant-lab"];
  }
  if (haystack.includes("dungeon puzzle") || haystack.includes("dungeon")) {
    return roomTemplates["dungeon-puzzle"];
  }
  if (haystack.includes("chem") || haystack.includes("lab")) {
    return roomTemplates["chemistry-lab"];
  }
  if (haystack.includes("math") || haystack.includes("vault") || haystack.includes("algebra")) {
    return roomTemplates["math-vault"];
  }
  if (haystack.includes("history") || haystack.includes("archive")) {
    return roomTemplates["history-archive"];
  }
  if (haystack.includes("biology") || haystack.includes("greenhouse") || haystack.includes("cell")) {
    return roomTemplates["biology-greenhouse"];
  }
  if (haystack.includes("library") || haystack.includes("book")) {
    return roomTemplates.library;
  }
  if (haystack.includes("museum") || haystack.includes("artifact")) {
    return roomTemplates.museum;
  }
  if (haystack.includes("office")) {
    return roomTemplates.office;
  }

  return roomTemplates.classroom;
}

function stringValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }

  if (typeof value === "number") {
    return String(value);
  }

  return undefined;
}
