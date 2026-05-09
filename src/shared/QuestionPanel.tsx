import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  checkAnswerWithHybridGrading,
  type AnswerCheckResult,
} from "./answerGrader";
import {
  isSpeechAnswerSupported,
  startRealtimeSpeechAnswer,
  type RealtimeSpeechAnswerSession,
  type VoiceAnswerState,
} from "./voice";

export type QuestionPanelQuestion = {
  id?: string;
  prompt?: string;
  question?: string;
  text?: string;
  acceptedAnswers: string[];
  hint?: string;
  explanation?: string;
  [key: string]: unknown;
};

export type QuestionPanelProps = {
  questions: QuestionPanelQuestion[];
  onCorrect: (
    question: QuestionPanelQuestion,
    answer: string,
    result: AnswerCheckResult,
  ) => void;
  onIncorrect?: (
    question: QuestionPanelQuestion,
    answer: string,
    result: AnswerCheckResult,
  ) => void;
  onCallGuide: (question: QuestionPanelQuestion) => void;
  onAllQuestionsComplete: () => void;
  canCallGuide?: boolean;
  className?: string;
  defaultInputMode?: "speech" | "type";
  questionContextLabel?: string;
  subject?: string;
  topic?: string;
};

function getQuestionPrompt(question: QuestionPanelQuestion) {
  return question.prompt ?? question.question ?? question.text ?? "Question";
}

function getQuestionSignature(question: QuestionPanelQuestion, index: number) {
  return question.id ?? `${index}:${getQuestionPrompt(question)}`;
}

export function QuestionPanel({
  questions,
  onCorrect,
  onIncorrect,
  onCallGuide,
  onAllQuestionsComplete,
  canCallGuide = true,
  className,
  questionContextLabel = "Discovered puzzle",
  subject,
  topic,
}: QuestionPanelProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [isCorrect, setIsCorrect] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [voiceState, setVoiceState] = useState<VoiceAnswerState>("idle");
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [isCheckingAnswer, setIsCheckingAnswer] = useState(false);
  const voiceSessionRef = useRef<RealtimeSpeechAnswerSession | null>(null);
  const completedQuestionSetRef = useRef<string | null>(null);

  const currentQuestion = questions[currentIndex];
  const isLastQuestion = currentIndex === questions.length - 1;
  const questionPrompt = currentQuestion ? getQuestionPrompt(currentQuestion) : "";
  const questionKey = currentQuestion
    ? getQuestionSignature(currentQuestion, currentIndex)
    : "empty";
  const questionsSignature = questions
    .map((question, index) => getQuestionSignature(question, index))
    .join("|");
  const speechSupported = isSpeechAnswerSupported();
  const isVoiceActive =
    voiceState === "listening" || voiceState === "transcribing";

  useEffect(() => {
    setCurrentIndex(0);
    completedQuestionSetRef.current = null;
  }, [questionsSignature]);

  useEffect(() => {
    voiceSessionRef.current?.stop();
    voiceSessionRef.current = null;
    setAnswer("");
    setIsCorrect(false);
    setFeedback(null);
    setVoiceState("idle");
    setVoiceStatus(null);
    setIsCheckingAnswer(false);
  }, [questionKey]);

  useEffect(() => {
    return () => {
      voiceSessionRef.current?.stop();
      voiceSessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (questions.length === 0 && completedQuestionSetRef.current !== questionsSignature) {
      completedQuestionSetRef.current = questionsSignature;
      onAllQuestionsComplete();
    }
  }, [onAllQuestionsComplete, questions.length, questionsSignature]);

  function completeAllQuestions() {
    if (completedQuestionSetRef.current === questionsSignature) {
      return;
    }

    completedQuestionSetRef.current = questionsSignature;
    onAllQuestionsComplete();
  }

  async function checkAnswer(submittedAnswer: string) {
    if (!currentQuestion || isCorrect || isCheckingAnswer) {
      return;
    }

    setIsCheckingAnswer(true);
    setFeedback("Checking answer...");

    const result = await checkAnswerWithHybridGrading({
      question: questionPrompt,
      acceptedAnswers: currentQuestion.acceptedAnswers,
      submittedAnswer,
      subject,
      topic,
    });

    setIsCheckingAnswer(false);

    if (!result.correct) {
      setFeedback(getIncorrectFeedback(result));
      onIncorrect?.(currentQuestion, submittedAnswer, result);
      return;
    }

    setIsCorrect(true);
    setFeedback(null);
    setAnswer(submittedAnswer);
    onCorrect(currentQuestion, submittedAnswer, result);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    stopVoiceAnswer();
    void checkAnswer(answer);
  }

  function handleCallGuideClick() {
    if (!currentQuestion || isCorrect || isCheckingAnswer || !canCallGuide) {
      return;
    }

    onCallGuide(currentQuestion);
  }

  async function handleVoiceAnswerClick() {
    if (isVoiceActive || isCorrect || isCheckingAnswer) {
      return;
    }

    try {
      setAnswer("");
      setFeedback(null);
      setVoiceState("listening");
      setVoiceStatus("Listening...");
      voiceSessionRef.current = await startRealtimeSpeechAnswer({
        onStateChange: (nextState) => {
          setVoiceState(nextState);

          if (nextState === "listening") {
            setVoiceStatus("Listening...");
          }

          if (nextState === "transcribing") {
            setVoiceStatus("Transcribing...");
          }

          if (nextState === "stopped") {
            setVoiceStatus("Stopped. Review or submit your answer.");
          }
        },
        onPartialTranscript: (transcript) => {
          setAnswer(transcript);
          setVoiceStatus("Transcribing...");
        },
        onFinalTranscript: (transcript) => {
          setAnswer(transcript);
          setVoiceStatus("Transcript ready. Review or submit your answer.");
        },
        onError: (message) => {
          setVoiceState("error");
          setVoiceStatus(message);
        },
      });
    } catch (error) {
      voiceSessionRef.current = null;
      setVoiceState("error");
      setVoiceStatus(
        error instanceof Error
          ? error.message
          : "Unable to start realtime speech-to-text.",
      );
    }
  }

  function stopVoiceAnswer() {
    if (!voiceSessionRef.current) {
      return;
    }

    voiceSessionRef.current.stop();
    voiceSessionRef.current = null;
    setVoiceState("transcribing");
    setVoiceStatus("Transcribing...");
  }

  function handleContinue() {
    if (!isLastQuestion) {
      setCurrentIndex((index) => index + 1);
      return;
    }

    completeAllQuestions();
  }

  if (!currentQuestion) {
    return (
      <section className={className} aria-live="polite">
        <p>No question is attached to this object.</p>
      </section>
    );
  }

  return (
    <section className={className} aria-labelledby="question-panel-title">
      <header>
        <p>{questionContextLabel}</p>
        <h2 id="question-panel-title">{questionPrompt}</h2>
      </header>

      {!isCorrect ? (
        <form onSubmit={handleSubmit}>
          <label htmlFor="question-panel-answer">Answer</label>
          <input
            id="question-panel-answer"
            type="text"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            autoComplete="off"
            autoFocus
            disabled={isCheckingAnswer}
          />
          <div className="question-actions">
            {!isVoiceActive ? (
              <button
                type="button"
                className="voice-answer-button"
                onClick={handleVoiceAnswerClick}
                disabled={isCheckingAnswer || !speechSupported}
              >
                Speak Answer
              </button>
            ) : (
              <button
                type="button"
                className="voice-stop-button"
                onClick={stopVoiceAnswer}
              >
                Stop
              </button>
            )}
            <button
              type="submit"
              disabled={
                answer.trim().length === 0 ||
                isCheckingAnswer ||
                isVoiceActive
              }
            >
              {isCheckingAnswer ? "Checking..." : "Check answer"}
            </button>
          </div>
          <p
            className={`voice-answer-status is-${voiceState}`}
            aria-live="polite"
          >
            Voice: {voiceStateLabel(voiceState)}
            {voiceStatus ? ` - ${voiceStatus}` : ""}
          </p>
          {!speechSupported ? (
            <p role="status">Speech is not supported here. Use typing instead.</p>
          ) : null}
        </form>
      ) : null}

      {feedback ? <p role="alert">{feedback}</p> : null}

      {currentQuestion.hint && !isCorrect ? (
        <div>
          <button
            type="button"
            onClick={handleCallGuideClick}
            disabled={!canCallGuide || isCheckingAnswer}
          >
            Call AI Guide
          </button>
        </div>
      ) : null}

      {isCorrect ? (
        <div className="correct-state" role="status" aria-live="polite">
          <div className="correct-tick" aria-hidden="true">✓</div>
          <p>Correct. The mechanism unlocks.</p>
          {currentQuestion.explanation ? <p>{currentQuestion.explanation}</p> : null}
          <button type="button" onClick={handleContinue}>
            Continue
          </button>
        </div>
      ) : null}
    </section>
  );
}

function getIncorrectFeedback(result: AnswerCheckResult) {
  if (result.source === "fallback") {
    return `Not quite. ${result.reason} Exact matching may be required until AI grading is available.`;
  }

  if (result.reason && result.reason !== "Answer was checked.") {
    return `Not quite. ${result.reason}`;
  }

  return "Not quite. Try again.";
}

function voiceStateLabel(state: VoiceAnswerState) {
  switch (state) {
    case "idle":
      return "idle";
    case "listening":
      return "listening";
    case "transcribing":
      return "transcribing";
    case "error":
      return "error";
    case "stopped":
      return "stopped";
  }
}
