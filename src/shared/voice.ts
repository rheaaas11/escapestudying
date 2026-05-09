export type VoiceAnswerState =
  | "idle"
  | "listening"
  | "transcribing"
  | "error"
  | "stopped";

export type RealtimeSpeechAnswerSession = {
  stop: () => void;
};

export type RealtimeSpeechAnswerCallbacks = {
  onStateChange: (state: VoiceAnswerState) => void;
  onPartialTranscript: (transcript: string) => void;
  onFinalTranscript: (transcript: string) => void;
  onError: (message: string) => void;
};

type RealtimeSessionTokenResponse = {
  clientSecret?: string;
  error?: string;
};

type RealtimeTranscriptionEvent = {
  type?: string;
  delta?: string;
  transcript?: string;
  error?: {
    message?: string;
  };
};

export function isSpeechAnswerSupported() {
  return (
    typeof window !== "undefined" &&
    "RTCPeerConnection" in window &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export async function startRealtimeSpeechAnswer(
  callbacks: RealtimeSpeechAnswerCallbacks,
): Promise<RealtimeSpeechAnswerSession> {
  if (!isSpeechAnswerSupported()) {
    throw new Error(
      "Realtime voice input needs microphone and WebRTC support in this browser.",
    );
  }

  let mediaStream: MediaStream | null = null;
  let peerConnection: RTCPeerConnection | null = null;
  let dataChannel: RTCDataChannel | null = null;
  let didStop = false;
  let stopTimeoutId: number | null = null;

  const closeSession = (state: VoiceAnswerState = "stopped") => {
    if (didStop) {
      return;
    }

    didStop = true;
    if (stopTimeoutId !== null) {
      window.clearTimeout(stopTimeoutId);
      stopTimeoutId = null;
    }
    dataChannel?.close();
    peerConnection?.close();
    mediaStream?.getTracks().forEach((track) => track.stop());
    callbacks.onStateChange(state);
  };

  const stop = () => {
    if (didStop) {
      return;
    }

    mediaStream?.getTracks().forEach((track) => track.stop());
    callbacks.onStateChange("transcribing");

    if (dataChannel?.readyState === "open") {
      try {
        dataChannel.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
      } catch {
        closeSession("stopped");
        return;
      }

      stopTimeoutId = window.setTimeout(() => closeSession("stopped"), 8_000);
      return;
    }

    closeSession("stopped");
  };

  try {
    callbacks.onStateChange("listening");
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    const { clientSecret } = await createRealtimeSessionToken();

    peerConnection = new RTCPeerConnection();
    dataChannel = peerConnection.createDataChannel("oai-events");
    let streamedTranscript = "";
    const activeStream = mediaStream;

    activeStream
      .getAudioTracks()
      .forEach((track) => peerConnection?.addTrack(track, activeStream));

    dataChannel.addEventListener("message", (event) => {
      const realtimeEvent = parseRealtimeEvent(event.data);

      if (!realtimeEvent) {
        return;
      }

      if (
        realtimeEvent.type ===
        "conversation.item.input_audio_transcription.delta"
      ) {
        streamedTranscript += realtimeEvent.delta ?? "";
        callbacks.onStateChange("transcribing");
        callbacks.onPartialTranscript(cleanTranscript(streamedTranscript));
        return;
      }

      if (
        realtimeEvent.type ===
        "conversation.item.input_audio_transcription.completed"
      ) {
        const finalTranscript = cleanTranscript(
          realtimeEvent.transcript ?? streamedTranscript,
        );

        if (finalTranscript) {
          callbacks.onFinalTranscript(finalTranscript);
        }

        closeSession("stopped");
        return;
      }

      if (realtimeEvent.type === "error") {
        callbacks.onError(
          realtimeEvent.error?.message ?? "OpenAI realtime transcription failed.",
        );
        closeSession("error");
      }
    });

    dataChannel.addEventListener("error", () => {
      callbacks.onError("Realtime transcription network connection failed.");
      closeSession("error");
    });

    peerConnection.addEventListener("connectionstatechange", () => {
      if (
        !didStop &&
        (peerConnection?.connectionState === "failed" ||
          peerConnection?.connectionState === "disconnected")
      ) {
        callbacks.onError("Realtime transcription connection was interrupted.");
        closeSession("error");
      }
    });

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    if (!offer.sdp) {
      throw new Error("Unable to create a microphone connection offer.");
    }

    const answerSdp = await createRealtimeWebRtcCall(offer.sdp, clientSecret);

    await peerConnection.setRemoteDescription({
      type: "answer",
      sdp: answerSdp,
    });

    return {
      stop,
    };
  } catch (error) {
    closeSession(error instanceof Error ? "error" : "stopped");
    throw new Error(getSpeechAnswerErrorMessage(error));
  }
}

async function createRealtimeSessionToken() {
  let response: Response;

  try {
    response = await fetch("/api/realtime-transcription-session", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch {
    throw new Error(
      "Unable to reach the local API server for realtime speech-to-text.",
    );
  }

  const data = (await response.json().catch(() => ({}))) as
    RealtimeSessionTokenResponse;

  if (!response.ok || !data.clientSecret) {
    throw new Error(
      data.error ?? "Unable to start an OpenAI realtime transcription session.",
    );
  }

  return {
    clientSecret: data.clientSecret,
  };
}

async function createRealtimeWebRtcCall(sdp: string, clientSecret: string) {
  let response: Response;

  try {
    response = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      body: sdp,
      headers: {
        Authorization: `Bearer ${clientSecret}`,
        "Content-Type": "application/sdp",
      },
    });
  } catch {
    throw new Error("Unable to connect to OpenAI realtime transcription.");
  }

  const answerSdp = await response.text();

  if (!response.ok) {
    throw new Error(
      answerSdp || "OpenAI realtime transcription connection failed.",
    );
  }

  return answerSdp;
}

function parseRealtimeEvent(data: unknown): RealtimeTranscriptionEvent | null {
  if (typeof data !== "string") {
    return null;
  }

  try {
    return JSON.parse(data) as RealtimeTranscriptionEvent;
  } catch {
    return null;
  }
}

function cleanTranscript(transcript: string) {
  return transcript.replace(/\s+/g, " ").trim();
}

function getSpeechAnswerErrorMessage(error: unknown) {
  if (error instanceof DOMException) {
    if (
      error.name === "NotAllowedError" ||
      error.name === "PermissionDeniedError"
    ) {
      return "Microphone permission was denied. Allow microphone access and try again.";
    }

    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "No microphone was found.";
    }
  }

  return error instanceof Error
    ? error.message
    : "Unable to start realtime speech-to-text.";
}

export async function speakGuideMessage(text: string) {
  if (await speakWithElevenLabsProxy(text)) {
    return;
  }

  speakWithBrowserVoice(text);
}

export type SpeakNarrationCue = {
  text?: string;
  elevenLabsModel?: string;
  voiceDirection?: string;
};

export async function speakNarrationCue(cue: SpeakNarrationCue | null | undefined) {
  const text = typeof cue?.text === "string" ? cue.text.trim() : "";

  if (!text) {
    return;
  }

  if (
    await speakWithElevenLabsProxy(text, {
      modelId: cue?.elevenLabsModel,
      voiceDirection: cue?.voiceDirection,
    })
  ) {
    return;
  }

  speakWithBrowserVoice(text);
}

let activeElevenLabsAudio: HTMLAudioElement | null = null;
let activeElevenLabsAudioUrl: string | null = null;

async function speakWithElevenLabsProxy(
  text: string,
  options: { modelId?: string; voiceDirection?: string } = {},
) {
  try {
    const response = await fetch("/api/elevenlabs/tts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        modelId: options.modelId,
        voiceDirection: options.voiceDirection,
      }),
    });

    if (!response.ok) {
      return false;
    }

    const audioBlob = await response.blob();
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);

    stopActiveElevenLabsAudio();
    activeElevenLabsAudio = audio;
    activeElevenLabsAudioUrl = audioUrl;
    audio.addEventListener(
      "ended",
      () => {
        if (activeElevenLabsAudio === audio) {
          activeElevenLabsAudio = null;
          activeElevenLabsAudioUrl = null;
        }

        URL.revokeObjectURL(audioUrl);
      },
      { once: true },
    );

    try {
      await audio.play();
    } catch {
      if (activeElevenLabsAudio === audio) {
        stopActiveElevenLabsAudio();
      } else {
        URL.revokeObjectURL(audioUrl);
      }

      return false;
    }

    return true;
  } catch {
    return false;
  }
}

function stopActiveElevenLabsAudio() {
  if (!activeElevenLabsAudio) {
    return;
  }

  activeElevenLabsAudio.pause();
  activeElevenLabsAudio = null;

  if (activeElevenLabsAudioUrl) {
    URL.revokeObjectURL(activeElevenLabsAudioUrl);
    activeElevenLabsAudioUrl = null;
  }
}

function speakWithBrowserVoice(text: string) {
  if (!("speechSynthesis" in window)) {
    return;
  }

  stopActiveElevenLabsAudio();
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);

  utterance.rate = 0.95;
  utterance.pitch = 1.02;
  window.speechSynthesis.speak(utterance);
}
