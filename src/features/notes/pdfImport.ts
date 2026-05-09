import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.mjs?url";
import type { NotesBankItem } from "../../shared/types";
import { createGrounding, type NoteGrounding } from "./noteGrounding";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfMetadata = {
  subject?: string;
  chapter?: string;
  difficulty?: NotesBankItem["difficulty"];
};

type ExtractedPdfChunk = {
  content: string;
  pageStart: number;
  pageEnd: number;
  heading?: string;
};

export type PdfExtractionResult = {
  notes: NotesBankItem[];
  grounding: Record<string, NoteGrounding>;
};

const normalizeWhitespace = (value: string) => value.replace(/\s+/g, " ").trim();

const titleCase = (value: string) =>
  value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1).toLowerCase()}`)
    .join(" ");

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const pickTopic = (text: string, index: number, heading?: string) => {
  const headingCandidate = heading?.replace(/^\d+(\.\d+)*\s*/, "").trim();

  if (headingCandidate && headingCandidate.length >= 4 && headingCandidate.length <= 72) {
    return headingCandidate;
  }

  const candidate = text
    .split(/[.!?]/)[0]
    .replace(/[^a-zA-Z0-9,;:()\- ]/g, "")
    .trim();

  if (candidate.length >= 8 && candidate.length <= 72) {
    return candidate;
  }

  return `Part ${index + 1}`;
};

const subjectKeywordGroups = [
  {
    subject: "Chemistry",
    keywords: [
      "acid",
      "base",
      "mole",
      "atom",
      "bond",
      "compound",
      "reaction",
      "oxidation",
      "periodic",
      "titration",
      "enthalpy",
      "organic",
    ],
  },
  {
    subject: "Physics",
    keywords: [
      "force",
      "motion",
      "velocity",
      "acceleration",
      "energy",
      "power",
      "momentum",
      "wave",
      "circuit",
      "current",
      "voltage",
      "field",
    ],
  },
  {
    subject: "Mathematics",
    keywords: [
      "equation",
      "function",
      "gradient",
      "algebra",
      "calculus",
      "derivative",
      "integral",
      "matrix",
      "vector",
      "probability",
      "geometry",
    ],
  },
  {
    subject: "Biology",
    keywords: [
      "cell",
      "enzyme",
      "dna",
      "gene",
      "protein",
      "photosynthesis",
      "respiration",
      "organism",
      "ecosystem",
      "evolution",
      "membrane",
    ],
  },
  {
    subject: "History",
    keywords: [
      "war",
      "empire",
      "revolution",
      "treaty",
      "colony",
      "government",
      "king",
      "dynasty",
      "source",
      "century",
      "movement",
    ],
  },
  {
    subject: "Geography",
    keywords: [
      "climate",
      "river",
      "plate",
      "erosion",
      "population",
      "urban",
      "settlement",
      "weather",
      "migration",
      "development",
    ],
  },
  {
    subject: "Economics",
    keywords: [
      "market",
      "demand",
      "supply",
      "price",
      "inflation",
      "gdp",
      "trade",
      "firm",
      "consumer",
      "producer",
      "elasticity",
    ],
  },
];

const inferSubject = (text: string, fallbackName: string) => {
  const normalizedText = text.toLowerCase();
  const scored = subjectKeywordGroups.map((group) => ({
    subject: group.subject,
    score: group.keywords.reduce((total, keyword) => {
      const matches = normalizedText.match(new RegExp(`\\b${keyword}\\w*\\b`, "g"));

      return total + (matches?.length ?? 0);
    }, 0),
  }));
  const best = scored.sort((a, b) => b.score - a.score)[0];

  if (best && best.score >= 3) return best.subject;

  return titleCase(fallbackName.replace(/\.pdf$/i, "")) || "Uploaded Notes";
};

const inferChapter = (chunks: ExtractedPdfChunk[], fallbackName: string) => {
  const heading = chunks
    .map((chunk) => chunk.heading)
    .find((value): value is string => Boolean(value && value.length >= 4 && value.length <= 72));

  if (heading) return heading.replace(/^\d+(\.\d+)*\s*/, "").trim();

  return titleCase(fallbackName.replace(/\.pdf$/i, "")) || "Imported Chapter";
};

const inferDifficulty = (text: string): NotesBankItem["difficulty"] => {
  const normalizedText = text.toLowerCase();
  const advancedTerms = [
    "differentiate",
    "evaluate",
    "derive",
    "synthesis",
    "equilibrium",
    "calculus",
    "quantum",
    "mechanism",
    "statistical",
    "analysis",
  ];
  const score = advancedTerms.reduce(
    (total, term) => total + (normalizedText.includes(term) ? 1 : 0),
    0,
  );

  if (score >= 4) return "Hard";
  if (score >= 2) return "Medium";

  return "Mixed";
};

const inferPdfMetadata = (
  chunks: ExtractedPdfChunk[],
  fileName: string,
  metadata: PdfMetadata,
) => {
  const combinedText = chunks
    .map((chunk) => `${chunk.heading ?? ""} ${chunk.content}`)
    .join(" ");

  return {
    subject: metadata.subject?.trim() || inferSubject(combinedText, fileName),
    chapter: metadata.chapter?.trim() || inferChapter(chunks, fileName),
    difficulty: metadata.difficulty ?? inferDifficulty(combinedText),
  };
};

const normalizeLineKey = (value: string) =>
  normalizeWhitespace(value)
    .toLowerCase()
    .replace(/\d+/g, "#")
    .replace(/[^a-z# ]/g, "")
    .trim();

const isHeading = (line: string) => {
  const cleaned = normalizeWhitespace(line);

  if (cleaned.length < 4 || cleaned.length > 90) return false;
  if (/^\d+(\.\d+)*\s+[A-Z][A-Za-z0-9 ,;:()\-]+$/.test(cleaned)) return true;
  if (
    /^[A-Z][A-Za-z0-9 ,;:()\-]+$/.test(cleaned) &&
    cleaned.split(" ").length <= 7 &&
    !/[.!?]$/.test(cleaned)
  ) {
    return true;
  }

  return false;
};

const pageLinesFromTextItems = (items: unknown[]) => {
  const rows = new Map<number, { x: number; text: string }[]>();

  items.forEach((rawItem, index) => {
    if (!rawItem || typeof rawItem !== "object" || !("str" in rawItem)) return;

    const item = rawItem as { str: string; transform?: number[] };
    const text = normalizeWhitespace(item.str);

    if (!text) return;

    const y = Math.round(item.transform?.[5] ?? index);
    const x = item.transform?.[4] ?? index;

    rows.set(y, [...(rows.get(y) ?? []), { x, text }]);
  });

  return [...rows.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, row]) =>
      normalizeWhitespace(
        row
          .sort((a, b) => a.x - b.x)
          .map((item) => item.text)
          .join(" "),
      ),
    )
    .filter((line) => line.length > 0);
};

const removeRepeatedPageLines = (pages: { pageNumber: number; lines: string[] }[]) => {
  const counts = new Map<string, number>();

  pages.forEach((page) => {
    const candidates = [...page.lines.slice(0, 4), ...page.lines.slice(-3)];

    new Set(candidates.map(normalizeLineKey).filter((line) => line.length > 6)).forEach(
      (line) => {
        counts.set(line, (counts.get(line) ?? 0) + 1);
      },
    );
  });

  const threshold = Math.max(2, Math.ceil(pages.length * 0.35));
  const repeated = new Set(
    [...counts.entries()]
      .filter(([, count]) => count >= threshold)
      .map(([line]) => line),
  );

  return pages.map((page) => ({
    ...page,
    lines: page.lines.filter((line) => !repeated.has(normalizeLineKey(line))),
  }));
};

const addOverlap = (chunks: ExtractedPdfChunk[], overlapLength = 180) =>
  chunks.map((chunk, index) => {
    if (index === 0) return chunk;

    const previous = chunks[index - 1].content;
    const overlap = previous.slice(Math.max(0, previous.length - overlapLength));

    return {
      ...chunk,
      content: normalizeWhitespace(`${overlap} ${chunk.content}`),
    };
  });

const splitPagesIntoChunks = (
  pages: { pageNumber: number; lines: string[] }[],
  maxLength = 1500,
): ExtractedPdfChunk[] => {
  const chunks: ExtractedPdfChunk[] = [];
  let current = "";
  let pageStart = pages[0]?.pageNumber ?? 1;
  let pageEnd = pageStart;
  let heading: string | undefined;

  const pushChunk = () => {
    const content = normalizeWhitespace(current);

    if (content.length > 80) {
      chunks.push({ content, pageStart, pageEnd, heading });
    }

    current = "";
    heading = undefined;
  };

  pages.forEach((page) => {
    page.lines.forEach((line) => {
      const cleaned = normalizeWhitespace(line);

      if (!cleaned) return;

      if (isHeading(cleaned) && current.length > 360) {
        pushChunk();
        pageStart = page.pageNumber;
      }

      if (!heading && isHeading(cleaned)) heading = cleaned;
      if (!current) pageStart = page.pageNumber;

      pageEnd = page.pageNumber;
      current = `${current} ${cleaned}`.trim();

      if (current.length >= maxLength) {
        pushChunk();
        pageStart = page.pageNumber;
      }
    });
  });

  pushChunk();

  if (chunks.length === 0) {
    return pages
      .map((page) => ({
        content: normalizeWhitespace(page.lines.join(" ")),
        pageStart: page.pageNumber,
        pageEnd: page.pageNumber,
      }))
      .filter((chunk) => chunk.content.length > 0);
  }

  return addOverlap(chunks);
};

export const extractNotesFromPdf = async (
  file: File,
  metadata: PdfMetadata = {},
): Promise<PdfExtractionResult> => {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages: { pageNumber: number; lines: string[] }[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const lines = pageLinesFromTextItems(textContent.items);

    pages.push({ pageNumber, lines });
  }

  const chunks = splitPagesIntoChunks(removeRepeatedPageLines(pages));
  const inferredMetadata = inferPdfMetadata(chunks, file.name, metadata);
  const subjectSlug = slugify(inferredMetadata.subject || "subject");
  const chapterSlug = slugify(inferredMetadata.chapter || file.name.replace(/\.pdf$/i, ""));
  const timestamp = Date.now();
  const grounding: Record<string, NoteGrounding> = {};

  const notes = chunks.map((chunk, index) => {
    const topic = pickTopic(chunk.content, index, chunk.heading);
    const note = {
      id: `${subjectSlug}-${chapterSlug}-pdf-${timestamp}-${index + 1}`,
      subject: inferredMetadata.subject,
      chapter: inferredMetadata.chapter,
      topic,
      difficulty: inferredMetadata.difficulty,
      content: chunk.content,
    };

    grounding[note.id] = createGrounding(note, {
      sourceType: "pdf",
      sourceName: file.name,
      pageStart: chunk.pageStart,
      pageEnd: chunk.pageEnd,
    });

    return note;
  });

  return { notes, grounding };
};
