import type { NotesBankItem } from "../../shared/types";

const STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "also",
  "and",
  "are",
  "because",
  "between",
  "body",
  "can",
  "for",
  "from",
  "has",
  "have",
  "into",
  "its",
  "may",
  "more",
  "not",
  "the",
  "their",
  "then",
  "there",
  "these",
  "this",
  "that",
  "they",
  "with",
  "when",
  "where",
  "which",
  "will",
  "would",
]);

export type RetrievalMode = "same-subject" | "mixed-subject";

export type RetrievedNote = {
  note: NotesBankItem;
  score: number;
  matchedKeywords: string[];
  reason: string;
};

export const tokenize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9+\- ]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));

export const extractKeywords = (value: string, limit = 10) => {
  const counts = new Map<string, number>();

  tokenize(value).forEach((token) => counts.set(token, (counts.get(token) ?? 0) + 1));

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([token]) => token);
};

export const qualityWarnings = (content: string) => {
  const warnings: string[] = [];
  const alphaNumeric = content.replace(/[^a-z0-9]/gi, "").length;
  const ratio = content.length > 0 ? alphaNumeric / content.length : 0;

  if (content.trim().length < 260) warnings.push("Short chunk");
  if (content.length > 2200) warnings.push("Long chunk");
  if (ratio < 0.45) warnings.push("Symbol-heavy text");
  if (extractKeywords(content, 4).length < 4) warnings.push("Few searchable terms");

  return warnings;
};

const fingerprint = (note: NotesBankItem) =>
  tokenize(note.content)
    .slice(0, 70)
    .join(" ");

export const retrieveNotes = ({
  notes,
  mode,
  subject,
  query,
  limit = 4,
}: {
  notes: NotesBankItem[];
  mode: RetrievalMode;
  subject: string;
  query: string;
  limit?: number;
}): RetrievedNote[] => {
  const scopedNotes =
    mode === "same-subject" ? notes.filter((note) => note.subject === subject) : notes;
  const queryTokens = tokenize(
    query || `${subject} ${scopedNotes.map((note) => note.topic).join(" ")}`,
  );
  const querySet = new Set(queryTokens);
  const docs = scopedNotes.map((note) => ({
    note,
    tokens: tokenize(`${note.subject} ${note.chapter} ${note.topic} ${note.content}`),
  }));
  const documentFrequency = new Map<string, number>();

  docs.forEach(({ tokens }) => {
    new Set(tokens).forEach((token) => {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    });
  });

  const scored = docs.map(({ note, tokens }) => {
    const counts = new Map<string, number>();

    tokens.forEach((token) => counts.set(token, (counts.get(token) ?? 0) + 1));

    let score = 0;
    const matchedKeywords: string[] = [];

    querySet.forEach((token) => {
      const termFrequency = counts.get(token) ?? 0;

      if (termFrequency === 0) return;

      const idf = Math.log((docs.length + 1) / ((documentFrequency.get(token) ?? 0) + 0.5)) + 1;

      score += idf * (termFrequency / (termFrequency + 1));
      matchedKeywords.push(token);
    });

    if (mode === "same-subject" && note.subject === subject) score += 2;
    if (note.difficulty === "Mixed") score += 0.35;
    score += Math.min(note.content.length / 1200, 1.2);

    const fallbackKeywords = extractKeywords(`${note.topic} ${note.content}`, 4);
    const shownKeywords =
      matchedKeywords.length > 0 ? matchedKeywords.slice(0, 5) : fallbackKeywords;

    return {
      note,
      score,
      matchedKeywords: shownKeywords,
      reason:
        matchedKeywords.length > 0
          ? `Matched ${shownKeywords.join(", ")}`
          : `Strong chunk keywords: ${shownKeywords.join(", ")}`,
    };
  });

  const selected: RetrievedNote[] = [];
  const seenTopics = new Set<string>();
  const seenFingerprints = new Set<string>();

  scored
    .sort((a, b) => b.score - a.score)
    .forEach((result) => {
      if (selected.length >= limit) return;

      const topicKey =
        mode === "mixed-subject"
          ? `${result.note.subject}-${result.note.topic}`
          : result.note.topic;
      const contentKey = fingerprint(result.note);

      if (seenTopics.has(topicKey) || seenFingerprints.has(contentKey)) return;

      seenTopics.add(topicKey);
      seenFingerprints.add(contentKey);
      selected.push(result);
    });

  return selected;
};
