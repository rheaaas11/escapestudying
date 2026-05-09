import type { NotesBankItem } from "../../shared/types";
import { extractKeywords, qualityWarnings } from "../rag/retrieval";

export const GROUNDING_STORAGE_KEY = "studyEscape.noteGrounding.v1";

export type NoteGrounding = {
  noteId: string;
  sourceType: "pdf" | "paste" | "sample";
  sourceName: string;
  pageStart?: number;
  pageEnd?: number;
  keywords: string[];
  qualityWarnings: string[];
};

export type GroundingMap = Record<string, NoteGrounding>;

const isGrounding = (value: unknown): value is NoteGrounding => {
  if (!value || typeof value !== "object") return false;

  const item = value as Partial<NoteGrounding>;

  return (
    typeof item.noteId === "string" &&
    ["pdf", "paste", "sample"].includes(String(item.sourceType)) &&
    typeof item.sourceName === "string" &&
    Array.isArray(item.keywords) &&
    Array.isArray(item.qualityWarnings)
  );
};

export const createGrounding = (
  note: NotesBankItem,
  source: Pick<NoteGrounding, "sourceType" | "sourceName" | "pageStart" | "pageEnd">,
): NoteGrounding => ({
  noteId: note.id,
  sourceType: source.sourceType,
  sourceName: source.sourceName,
  pageStart: source.pageStart,
  pageEnd: source.pageEnd,
  keywords: extractKeywords(note.content, 8),
  qualityWarnings: qualityWarnings(note.content),
});

export const loadGrounding = (): GroundingMap => {
  const stored = window.localStorage.getItem(GROUNDING_STORAGE_KEY);

  if (!stored) return {};

  try {
    const parsed = JSON.parse(stored);

    if (
      parsed &&
      typeof parsed === "object" &&
      Object.values(parsed as Record<string, unknown>).every(isGrounding)
    ) {
      return parsed as GroundingMap;
    }
  } catch {
    return {};
  }

  return {};
};

export const saveGrounding = (grounding: GroundingMap) => {
  window.localStorage.setItem(GROUNDING_STORAGE_KEY, JSON.stringify(grounding));
};

export const pruneGrounding = (
  notes: NotesBankItem[],
  grounding: GroundingMap,
): GroundingMap => {
  const ids = new Set(notes.map((note) => note.id));

  return Object.fromEntries(
    Object.entries(grounding).filter(([noteId]) => ids.has(noteId)),
  );
};
