export type GuideHintRequest = {
  roomTheme: string;
  subject: string;
  chapter: string;
  topic: string;
  questionPrompt: string;
  studentAttempt?: string;
  existingHint?: string;
  explanation?: string;
  acceptedAnswers?: readonly string[];
  guideName?: string;
  guideRole?: string;
  guideImageUrl?: string;
  guideCostume?: string;
};

export type GuideHintResponse = {
  guideName: string;
  guideRole: string;
  guideImageUrl?: string;
  guideCostume: string;
  message: string;
  source?: "ai" | "local";
};

export type GuideHintProvider = (
  request: GuideHintRequest,
) => Promise<GuideHintResponse>;

type GuideProfile = Omit<GuideHintResponse, "message">;

const GUIDE_PROFILES: Record<string, GuideProfile> = {
  chemistry: {
    guideName: "Dr. Nova",
    guideRole: "Lab Assistant",
    guideCostume: "White lab coat, safety goggles, nitrile gloves, and a clean lab badge",
  },
  math: {
    guideName: "Cipher",
    guideRole: "Vault Analyst",
    guideCostume: "Tailored dark suit with a digital lock gauntlet",
  },
  history: {
    guideName: "Professor Vale",
    guideRole: "Archive Curator",
    guideCostume: "Formal scholar coat with archival gloves and brass spectacles",
  },
  biology: {
    guideName: "Dr. Fern",
    guideRole: "Greenhouse Botanist",
    guideCostume: "Botanist field jacket with leaf pins and lab gloves",
  },
};

export const mockGuideHintProvider: GuideHintProvider = async (request) => {
  const profile = request.guideName
    ? {
        guideName: request.guideName,
        guideRole: request.guideRole || "Study Guide",
        guideImageUrl: request.guideImageUrl,
        guideCostume: request.guideCostume || "Subject avatar selected for this generated room",
      }
    : getGuideProfile(`${request.roomTheme} ${request.subject}`);
  const aiMessage = await requestAiGuideHint(request);

  if (aiMessage) {
    return {
      ...profile,
      message: aiMessage,
      source: "ai",
    };
  }

  return {
    ...profile,
    message: buildLocalGuideHint(request),
    source: "local",
  };
};

async function requestAiGuideHint(request: GuideHintRequest): Promise<string | null> {
  try {
    const response = await fetch("/api/guide-hint", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
    });
    const data = (await response.json().catch(() => ({}))) as { message?: unknown };
    const message = typeof data.message === "string" ? data.message.trim() : "";

    return response.ok && message ? message : null;
  } catch {
    return null;
  }
}

function buildLocalGuideHint(request: GuideHintRequest) {
  const hint = conciseSentence(request.existingHint, 180);
  const explanation = removeAcceptedAnswerLeaks(
    conciseSentence(request.explanation, 220),
    request.acceptedAnswers ?? [],
  );
  const concept = inferConceptLabel(request);
  const subject = request.subject.toLocaleLowerCase();
  const parts = [
    hint
      ? `Focus on this clue: ${hint}`
      : `Focus on the concept being tested: ${concept}.`,
  ];

  if (explanation) {
    parts.push(`Concept reminder: ${explanation}`);
  }

  if (subject.includes("physics")) {
    parts.push(
      "For Physics locks, decide whether the prompt is asking for a definition, a formula relationship, a unit, or a graph meaning; then answer that directly.",
    );
  } else {
    parts.push(
      "Identify the exact idea the question is testing, then answer with the key term or relationship rather than a sentence from the notes.",
    );
  }

  parts.push("Local hint mode is being used because the AI guide endpoint is unavailable.");

  return parts.join(" ");
}

function inferConceptLabel(request: GuideHintRequest) {
  const prompt = request.questionPrompt
    .replace(/[“”"']/g, "")
    .replace(/\?/g, "")
    .trim();

  if (request.topic) {
    return `${request.topic} -> ${prompt.slice(0, 90)}`;
  }

  return prompt.slice(0, 120) || "the current room concept";
}

function conciseSentence(value: unknown, maxLength: number) {
  if (typeof value !== "string") {
    return "";
  }

  const compact = value.replace(/\s+/g, " ").trim();

  if (compact.length <= maxLength) {
    return compact;
  }

  return `${compact.slice(0, maxLength - 1).trim()}...`;
}

function removeAcceptedAnswerLeaks(text: string, acceptedAnswers: readonly string[]) {
  let sanitized = text;

  for (const answer of acceptedAnswers) {
    const trimmedAnswer = answer.trim();

    if (trimmedAnswer.length < 3) {
      continue;
    }

    sanitized = sanitized.replaceAll(trimmedAnswer, "the target concept");
  }

  return sanitized;
}

export function getGuideProfile(roomTheme: string): GuideProfile {
  const normalizedTheme = roomTheme.toLocaleLowerCase();

  if (normalizedTheme.includes("chem")) {
    return GUIDE_PROFILES.chemistry;
  }

  if (normalizedTheme.includes("math") || normalizedTheme.includes("vault")) {
    return GUIDE_PROFILES.math;
  }

  if (normalizedTheme.includes("history") || normalizedTheme.includes("archive")) {
    return GUIDE_PROFILES.history;
  }

  if (normalizedTheme.includes("bio") || normalizedTheme.includes("greenhouse")) {
    return GUIDE_PROFILES.biology;
  }

  return {
    guideName: "Astra",
    guideRole: "Escape Room Guide",
    guideCostume: "Adaptive expedition outfit matching the room environment",
  };
}
