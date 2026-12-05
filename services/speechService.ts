// Type augmentation for browser speech APIs
interface IWindow extends Window {
  webkitSpeechRecognition: any;
  SpeechRecognition: any;
  activeUtterance?: SpeechSynthesisUtterance;
}

export interface SpeechRecognitionController {
  stop: () => void;
  abort: () => void;
}

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  voiceName?: string;
  onStart?: () => void;
  onWordPulse?: () => void;
  onEnd?: () => void;
}

let activeSpeechToken = 0;

/**
 * Checks if browser SpeechRecognition is available.
 */
export const isSpeechRecognitionSupported = (): boolean => {
  const win = window as unknown as IWindow;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
};

/**
 * Starts the microphone with live interim transcript updates.
 * Returns a controller to stop or abort recognition.
 */
export const startListening = (
  onResult: (text: string, isFinal: boolean) => void,
  onEnd: () => void,
  onError: (msg: string) => void
): SpeechRecognitionController | null => {
  const win = window as unknown as IWindow;
  const SpeechInfo = win.SpeechRecognition || win.webkitSpeechRecognition;

  if (!SpeechInfo) {
    onError("Browser does not support Speech Recognition.");
    return null;
  }

  const recognition = new SpeechInfo();
  recognition.lang = "en-US";
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;

  let finished = false;

  recognition.onresult = (event: any) => {
    let combined = "";
    let isFinal = false;
    for (let i = 0; i < event.results.length; i++) {
      combined += event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        isFinal = true;
      }
    }
    onResult(combined.trim(), isFinal);
  };

  recognition.onerror = (event: any) => {
    if (event.error === "no-speech" || event.error === "aborted") {
      // Treat quiet timeout or manual abort gracefully
      return;
    }
    console.error("Speech Error:", event.error);
    if (!finished) {
      finished = true;
      onError(event.error);
    }
  };

  recognition.onend = () => {
    if (!finished) {
      finished = true;
      onEnd();
    }
  };

  try {
    recognition.start();
    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          // ignore if already stopped
        }
      },
      abort: () => {
        finished = true;
        try {
          recognition.abort();
        } catch {
          // ignore
        }
      },
    };
  } catch (e) {
    console.error("Failed to start recognition:", e);
    onError("Microphone start failed.");
    return null;
  }
};

/**
 * Converts Markdown-rich Gemini output into natural spoken text.
 */
export function prepareTextForSpeech(markdown: string): string {
  let text = markdown;

  // Replace fenced code blocks with a concise spoken notice
  text = text.replace(/```[\s\S]*?```/g, " Here is the code snippet in the chat. ");

  // Convert markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1");

  // Strip raw URLs so TTS doesn't spell out https colon slash slash
  text = text.replace(/https?:\/\/\S+/g, "link");

  // Remove markdown symbols (#, *, _, `, >)
  text = text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/^>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

/**
 * Splits long text into sentence chunks (~160 chars) so Chrome SpeechSynthesis
 * never silently cuts off on long Gemini responses.
 */
function splitIntoSpeechChunks(text: string, maxLen = 170): string[] {
  if (!text) return [];
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const chunks: string[] = [];
  let current = "";

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if ((current + " " + sentence).trim().length <= maxLen) {
      current = (current + " " + sentence).trim();
    } else {
      if (current) chunks.push(current);
      if (sentence.length <= maxLen) {
        current = sentence;
      } else {
        // Hard-split very long sentences by words
        const words = sentence.split(/\s+/);
        let part = "";
        for (const w of words) {
          if ((part + " " + w).trim().length <= maxLen) {
            part = (part + " " + w).trim();
          } else {
            if (part) chunks.push(part);
            part = w;
          }
        }
        current = part;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export const getAvailableVoices = (): SpeechSynthesisVoice[] => {
  if (typeof window === "undefined" || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices();
};

export const stopSpeaking = (): void => {
  activeSpeechToken++;
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
  const win = window as unknown as IWindow;
  win.activeUtterance = undefined;
};

/**
 * Speaks Gemini's response naturally in chunks with interruptibility.
 */
export const speakText = (text: string, options: SpeakOptions = {}) => {
  const {
    rate = 1.0,
    pitch = 1.03,
    voiceName,
    onStart,
    onWordPulse,
    onEnd,
  } = options;

  if (typeof window === "undefined" || !window.speechSynthesis) {
    onEnd?.();
    return;
  }

  const cleanSpoken = prepareTextForSpeech(text);
  if (!cleanSpoken) {
    onEnd?.();
    return;
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  const myToken = ++activeSpeechToken;
  const chunks = splitIntoSpeechChunks(cleanSpoken);
  if (chunks.length === 0) {
    onEnd?.();
    return;
  }

  const voices = synth.getVoices();
  const preferredVoice =
    (voiceName ? voices.find((v) => v.name === voiceName) : undefined) ||
    voices.find((v) => v.name.includes("Google US English")) ||
    voices.find((v) => v.name.includes("Natural") && v.lang.startsWith("en")) ||
    voices.find((v) => v.lang === "en-US") ||
    voices[0];

  const win = window as unknown as IWindow;
  let started = false;
  let index = 0;

  const speakNext = () => {
    if (myToken !== activeSpeechToken) return;

    if (index >= chunks.length) {
      win.activeUtterance = undefined;
      onEnd?.();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunks[index]);
    win.activeUtterance = utterance;

    if (preferredVoice) utterance.voice = preferredVoice;
    utterance.rate = rate;
    utterance.pitch = pitch;

    utterance.onstart = () => {
      if (myToken !== activeSpeechToken) return;
      if (!started) {
        started = true;
        onStart?.();
      }
      onWordPulse?.();
    };

    utterance.onboundary = () => {
      if (myToken !== activeSpeechToken) return;
      onWordPulse?.();
    };

    utterance.onend = () => {
      if (myToken !== activeSpeechToken) return;
      index += 1;
      speakNext();
    };

    utterance.onerror = (e) => {
      if (myToken !== activeSpeechToken) return;
      console.warn("Speech Synthesis chunk error:", e);
      win.activeUtterance = undefined;
      onEnd?.();
    };

    try {
      synth.speak(utterance);
    } catch {
      win.activeUtterance = undefined;
      onEnd?.();
    }
  };

  speakNext();
};
