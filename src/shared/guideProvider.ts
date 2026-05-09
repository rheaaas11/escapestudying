export type GuideHintRequest = {
  roomTheme: string;
  subject: string;
  chapter: string;
  topic: string;
  questionPrompt: string;
  studentAttempt?: string;
  existingHint?: string;
};

export type GuideHintResponse = {
  guideName: string;
  guideRole: string;
  guideImageUrl?: string;
  guideCostume: string;
  message: string;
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
  const profile = getGuideProfile(`${request.roomTheme} ${request.subject}`);
  const hint = request.existingHint?.trim();
  const message = hint
    ? `${hint} Think it through, then try the lock again.`
    : "Look for the key concept in the question. The wording is pointing you toward the unlock clue.";

  return {
    ...profile,
    message,
  };
};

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
