import type {
  NoteRoomPlanHint,
  NotesBankItem,
  SelectedNotesPayload,
} from "../../shared/types";
import { extractNotesFromPdf, type PdfMetadata } from "../notes/pdfImport";
import type { GroundingMap } from "../notes/noteGrounding";
import { retrieveNotes, type RetrievalMode } from "../rag/retrieval";

export type StudentUploadHandoff = {
  payload: SelectedNotesPayload;
  importedNotes: NotesBankItem[];
  grounding: GroundingMap;
};

export type StudentUploadHandoffOptions = {
  mode?: RetrievalMode;
  subject?: string;
  query?: string;
  roomNoteCount?: number;
  metadata?: PdfMetadata;
};

const cleanForHandoff = (note: NotesBankItem): NotesBankItem => ({
  id: note.id,
  subject: note.subject,
  chapter: note.chapter,
  topic: note.topic,
  difficulty: note.difficulty,
  content: note.content,
});

const hintStopWords = new Set([
  "about",
  "after",
  "answer",
  "because",
  "before",
  "between",
  "chapter",
  "correct",
  "define",
  "describe",
  "during",
  "example",
  "which",
  "while",
  "there",
  "these",
  "those",
  "through",
  "using",
  "question",
]);

const subjectObjectIdeas: Record<string, string[]> = {
  chemistry: [
    "lab notebook",
    "molecular model",
    "reagent cabinet",
    "burette stand",
    "pH meter",
    "spectrometer",
    "fume hood",
  ],
  physics: [
    "control panel",
    "gravity chamber",
    "prism table",
    "circuit board",
    "telescope",
    "gyroscope",
    "wave tank",
  ],
  history: [
    "scroll",
    "statue inscription",
    "battle map",
    "artifact case",
    "senate tablet",
    "archive drawer",
    "timeline mosaic",
  ],
  mathematics: [
    "equation wall",
    "number dial",
    "proof tablet",
    "geometry grid",
    "vector rail",
    "locked graph drawer",
  ],
  biology: [
    "microscope",
    "specimen pod",
    "gene panel",
    "cell diagram",
    "culture dish",
    "ecosystem terrarium",
  ],
};

const environmentForNote = (note: NotesBankItem, keywords: string[]) => {
  const haystack = `${note.subject} ${note.topic} ${keywords.join(" ")} ${note.content}`.toLowerCase();

  if (haystack.includes("roman") || haystack.includes("senate")) {
    return "ancient Roman archive with forum maps, senate tablets, and inscription niches";
  }
  if (haystack.includes("war") || haystack.includes("battle") || haystack.includes("revolution")) {
    return "historical war-room archive with campaign maps and source drawers";
  }
  if (haystack.includes("wave") || haystack.includes("lens") || haystack.includes("diffraction")) {
    return "orbital optics chamber with prism benches and wave displays";
  }
  if (haystack.includes("circuit") || haystack.includes("voltage") || haystack.includes("current")) {
    return "electromagnetic research module with circuit bays and field coils";
  }
  if (haystack.includes("acid") || haystack.includes("base") || haystack.includes("titration")) {
    return "titration teaching lab with reagent shelves and pH stations";
  }
  if (haystack.includes("cell") || haystack.includes("gene") || haystack.includes("enzyme")) {
    return "bio-research greenhouse with specimen pods and microscopy benches";
  }

  return `${note.subject} immersive study room based on ${note.topic}`;
};

const extractKeywordsForHint = (text: string, topic: string) => {
  const counts = new Map<string, number>();

  text
    .toLowerCase()
    .match(/\b[a-z][a-z-]{3,}\b/g)
    ?.forEach((word) => {
      if (!hintStopWords.has(word)) {
        counts.set(word, (counts.get(word) ?? 0) + 1);
      }
    });

  topic
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3)
    .forEach((word) => counts.set(word, (counts.get(word) ?? 0) + 3));

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word)
    .slice(0, 10);
};

const extractFormulasForHint = (text: string) =>
  Array.from(
    new Set(
      [...text.matchAll(/\b[A-Za-z][A-Za-z0-9_()]*\s*=\s*[^.;\n]{1,34}/g)]
        .map(([formula]) => formula.replace(/\s+/g, " ").trim())
        .filter((formula) => formula.length <= 42),
    ),
  ).slice(0, 5);

const extractPeoplePlacesForHint = (text: string) =>
  Array.from(
    new Set(
      [...text.matchAll(/\b[A-Z][a-z]+(?:\s+(?:of|the|de|[A-Z][a-z]+)){0,3}\b/g)]
        .map(([value]) => value.trim())
        .filter((value) => value.length > 4),
    ),
  ).slice(0, 6);

const createRoomPlanHints = (notes: NotesBankItem[]): NoteRoomPlanHint[] =>
  notes.map((note) => {
    const subjectKey = note.subject.toLowerCase();
    const objectIdeas =
      Object.entries(subjectObjectIdeas).find(([key]) => subjectKey.includes(key))?.[1] ??
      ["notebook", "diagram wall", "tool station", "reference shelf", "locked case"];
    const keywords = extractKeywordsForHint(note.content, note.topic);
    const formulas = extractFormulasForHint(note.content);
    const peoplePlaces = extractPeoplePlacesForHint(note.content);
    const environmentConcept = environmentForNote(note, keywords);

    return {
      noteId: note.id,
      subject: note.subject,
      topic: note.topic,
      environmentConcept,
      visualStyle: `${environmentConcept}, with 360-degree room zones, subject-specific props, readable labels, varied lighting, and hidden clue objects.`,
      vocabulary: keywords,
      peoplePlaces,
      formulas,
      processes: keywords.filter((keyword) =>
        /(tion|ment|ing|sis|ance|ence)$/.test(keyword),
      ).slice(0, 6),
      clueObjectIdeas: objectIdeas.slice(0, 5),
      decorativeObjectIdeas: objectIdeas.slice(2).concat(keywords.slice(0, 3)).slice(0, 6),
      roomZones: [
        "front overview wall",
        "left evidence or equipment wall",
        "right experiment or artifact bay",
        "back final door",
        "central worktable",
        "ceiling or floor hidden mechanism",
      ],
      levelTheme: `${note.subject} / ${note.topic}`,
    };
  });

export const selectNotesForRoom = ({
  notes,
  mode = "same-subject",
  subject,
  query,
  limit = 4,
}: {
  notes: NotesBankItem[];
  mode?: RetrievalMode;
  subject?: string;
  query?: string;
  limit?: number;
}) => {
  const inferredSubject = subject || notes[0]?.subject || "";
  const scopedNotes =
    mode === "same-subject" && inferredSubject
      ? notes.filter((note) => note.subject === inferredSubject)
      : notes;
  const retrieved = retrieveNotes({
    notes,
    mode,
    subject: inferredSubject,
    query: query || inferredSubject,
    limit,
  }).map((result) => result.note);
  const selected = [...retrieved];
  const selectedIds = new Set(selected.map((note) => note.id));

  scopedNotes
    .filter((note) => !selectedIds.has(note.id))
    .sort((a, b) => b.content.length - a.content.length)
    .forEach((note) => {
      if (selected.length < limit) selected.push(note);
    });

  return selected.slice(0, limit).map(cleanForHandoff);
};

export const prepareStudentUploadHandoff = async (
  files: File | File[],
  options: StudentUploadHandoffOptions = {},
): Promise<StudentUploadHandoff> => {
  const uploadFiles = Array.isArray(files) ? files : [files];

  if (uploadFiles.length === 0) {
    throw new Error("Upload at least one PDF.");
  }

  const imported = await Promise.all(
    uploadFiles.map((file) => extractNotesFromPdf(file, options.metadata)),
  );
  const importedNotes = imported.flatMap((result) => result.notes);
  const grounding = imported.reduce<GroundingMap>(
    (combined, result) => ({ ...combined, ...result.grounding }),
    {},
  );
  const roomNoteCount = options.roomNoteCount ?? 4;
  const selectedNotes = selectNotesForRoom({
    notes: importedNotes,
    mode: options.mode ?? "same-subject",
    subject: options.subject,
    query: options.query,
    limit: roomNoteCount,
  });

  if (selectedNotes.length === 0) {
    throw new Error(
      "The uploaded PDFs did not produce usable chunks. Upload selectable-text notes.",
    );
  }

  return {
    payload: {
      mode: options.mode ?? "same-subject",
      selectedNotes,
      roomPlanHints: createRoomPlanHints(selectedNotes),
    },
    importedNotes,
    grounding,
  };
};
