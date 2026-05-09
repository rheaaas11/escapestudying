export type AnswerCheckSource = "exact" | "ai" | "fallback";

export type AnswerCheckRequest = {
  question: string;
  acceptedAnswers: string[];
  submittedAnswer: string;
  subject?: string;
  topic?: string;
};

export type AnswerCheckResult = {
  correct: boolean;
  confidence: number;
  reason: string;
  source: AnswerCheckSource;
};

export function normalizeAnswer(answer: string) {
  return answer.trim().toLocaleLowerCase();
}

export function isExactAcceptedAnswer(
  submittedAnswer: string,
  acceptedAnswers: readonly string[],
) {
  const normalizedSubmitted = normalizeAnswer(submittedAnswer);

  return acceptedAnswers.some(
    (acceptedAnswer) => normalizeAnswer(acceptedAnswer) === normalizedSubmitted,
  );
}

export async function checkAnswerWithHybridGrading(
  request: AnswerCheckRequest,
): Promise<AnswerCheckResult> {
  if (isExactAcceptedAnswer(request.submittedAnswer, request.acceptedAnswers)) {
    return {
      correct: true,
      confidence: 1,
      reason: "Matched an accepted answer exactly.",
      source: "exact",
    };
  }

  try {
    const response = await fetch("/api/answer-check", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
    });

    const result = (await response.json().catch(() => ({}))) as Partial<AnswerCheckResult>;

    if (!response.ok) {
      return normalizeAnswerCheckResult(result, "AI answer checking is unavailable.");
    }

    return normalizeAnswerCheckResult(result, "Answer was checked.");
  } catch {
    return fallbackIncorrect();
  }
}

function normalizeAnswerCheckResult(
  result: Partial<AnswerCheckResult>,
  fallbackReason: string,
): AnswerCheckResult {
  return {
    correct: result.correct === true,
    confidence:
      typeof result.confidence === "number"
        ? Math.max(0, Math.min(1, result.confidence))
        : 0,
    reason:
      typeof result.reason === "string" && result.reason.trim().length > 0
        ? result.reason
        : fallbackReason,
    source: result.source === "ai" || result.source === "exact" ? result.source : "fallback",
  };
}

function fallbackIncorrect(): AnswerCheckResult {
  return {
    correct: false,
    confidence: 0,
    reason: "AI answer checking is unavailable.",
    source: "fallback",
  };
}
