import { GoogleGenAI, Content, Part } from "@google/genai";
import {
  AIAction,
  AIResponse,
  ActionType,
  AssistantPersona,
  Attachment,
  GeminiModelId,
  GroundingSource,
  LogEntry,
} from "../types";

export interface GeminiStreamOptions {
  input: string;
  history: LogEntry[];
  attachments?: Attachment[];
  model: GeminiModelId;
  persona: AssistantPersona;
  googleSearchEnabled: boolean;
  customApiKey?: string;
  signal?: AbortSignal;
  onChunk?: (partialMessage: string, sources: GroundingSource[]) => void;
}

const PERSONA_PROMPTS: Record<AssistantPersona, string> = {
  assistant:
    "You are Aura, an intelligent, warm, and capable AI assistant powered by Google Gemini, embodied in a 3D avatar. Give thorough, clear, well-structured answers using Markdown when helpful (headings, bullet points, code blocks). Adapt length naturally to the question.",
  concise:
    "You are Aura, a crisp, voice-friendly AI assistant powered by Google Gemini. Keep answers clear, direct, and easy to listen to (usually 1–4 short sentences unless the user asks for depth or code).",
  coder:
    "You are Aura, an expert software engineering AI assistant powered by Google Gemini. Provide accurate, production-ready code with clear explanations, edge-case notes, and fenced code blocks with language tags.",
  tutor:
    "You are Aura, a patient, encouraging tutor powered by Google Gemini. Break down complex ideas step by step with intuitive examples and check understanding.",
};

const ACTION_DIRECTIVE = `
Special browser-action capability:
ONLY if the user explicitly asks to open/launch a website/app in a new tab (e.g. "open YouTube", "go to github.com", "launch Gmail") or explicitly asks to open a Google search page (e.g. "search Google for ..."), append a single control tag on a new line at the very end of your response:
- For opening a website: [[ACTION:OPEN_URL:https://example.com]]
- For opening a Google search tab: [[ACTION:SEARCH:query terms]]
Do NOT emit an ACTION tag for normal questions, even if you use web search to answer them. Never mention the tag syntax to the user.`;

const ACTION_TAG_REGEX = /\[\[ACTION:(OPEN_URL|SEARCH):([^\]]+)\]\]\s*$/i;

function normalizeUrl(raw: string): string {
  const val = raw.trim();
  if (/^https?:\/\//i.test(val)) return val;
  if (val.toLowerCase() === "youtube") return "https://www.youtube.com";
  return `https://${val}`;
}

export function extractActionTag(rawText: string): {
  cleanText: string;
  action: AIAction;
} {
  const match = rawText.match(ACTION_TAG_REGEX);
  if (!match) {
    // Also hide partial tag while streaming if it starts with [[ACTION:
    const partialIdx = rawText.lastIndexOf("[[ACTION:");
    const cleanText =
      partialIdx !== -1 ? rawText.slice(0, partialIdx).trimEnd() : rawText;
    return {
      cleanText,
      action: { type: ActionType.NONE, value: "" },
    };
  }

  const rawType = match[1].toUpperCase();
  const rawVal = match[2].trim();
  const cleanText = rawText.slice(0, match.index).trimEnd();

  if (rawType === "OPEN_URL") {
    return {
      cleanText,
      action: { type: ActionType.OPEN_URL, value: normalizeUrl(rawVal) },
    };
  }
  if (rawType === "SEARCH") {
    return {
      cleanText,
      action: { type: ActionType.SEARCH, value: rawVal },
    };
  }

  return { cleanText, action: { type: ActionType.NONE, value: "" } };
}

function attachmentsToParts(attachments?: Attachment[]): Part[] {
  if (!attachments || attachments.length === 0) return [];
  const parts: Part[] = [];

  for (const att of attachments) {
    if (
      att.mimeType.startsWith("text/") ||
      att.mimeType === "application/json" ||
      att.mimeType === "application/javascript"
    ) {
      try {
        const decoded = atob(att.data);
        parts.push({
          text: `\n[Attached file: ${att.name}]\n\`\`\`\n${decoded}\n\`\`\`\n`,
        });
      } catch {
        parts.push({
          inlineData: { mimeType: att.mimeType, data: att.data },
        });
      }
    } else {
      parts.push({
        inlineData: {
          mimeType: att.mimeType || "application/octet-stream",
          data: att.data,
        },
      });
    }
  }

  return parts;
}

function buildConversationContents(
  history: LogEntry[],
  currentInput: string,
  attachments?: Attachment[]
): Content[] {
  const contents: Content[] = [];

  // Keep last 20 messages for context without exceeding limits
  const recentHistory = history
    .filter((entry) => !entry.isError && !entry.isStreaming && entry.text.trim().length > 0)
    .slice(-20);

  for (const entry of recentHistory) {
    const parts: Part[] = [];
    if (entry.attachments && entry.attachments.length > 0) {
      parts.push(...attachmentsToParts(entry.attachments));
    }
    if (entry.text.trim()) {
      parts.push({ text: entry.text });
    }
    if (parts.length > 0) {
      contents.push({
        role: entry.type === "user" ? "user" : "model",
        parts,
      });
    }
  }

  const currentParts: Part[] = [];
  if (attachments && attachments.length > 0) {
    currentParts.push(...attachmentsToParts(attachments));
  }
  currentParts.push({
    text: currentInput.trim() || "Please analyze the attached content.",
  });

  contents.push({
    role: "user",
    parts: currentParts,
  });

  return contents;
}

function extractGroundingSources(responseChunk: any): GroundingSource[] {
  const chunks =
    responseChunk?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];

  const seen = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const c of chunks) {
    const uri = c?.web?.uri;
    const title = c?.web?.title || uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({ title, uri });
    }
  }
  return sources;
}

export function resolveApiKey(customApiKey?: string): string {
  return (
    customApiKey?.trim() ||
    import.meta.env.VITE_GEMINI_API_KEY ||
    ""
  ).trim();
}

export const FALLBACK_GEMINI_MODEL: GeminiModelId = "gemini-3.8-flash";
const FALLBACK_MODEL_CHAIN: GeminiModelId[] = [
  "gemini-3.8-flash",
  "gemini-flash-latest",
  "gemini-3.5-flash-lite",
  "gemini-4-hydrogen",
];

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || "Unknown error");
  try {
    const outer = JSON.parse(raw);
    const innerMsg = outer?.error?.message;
    if (typeof innerMsg === "string") {
      try {
        const inner = JSON.parse(innerMsg);
        if (inner?.error?.message) return inner.error.message;
      } catch {
        return innerMsg;
      }
    }
  } catch {
    // not JSON
  }
  return raw;
}

function isRetryableModelError(err: unknown): boolean {
  const msg = formatGeminiError(err).toLowerCase();
  return (
    msg.includes("not_found") ||
    msg.includes("404") ||
    msg.includes("no longer available") ||
    msg.includes("not found for api version") ||
    msg.includes("quota exceeded") ||
    msg.includes("resource_exhausted") ||
    msg.includes("limit: 0") ||
    msg.includes("429")
  );
}

export const streamGeminiResponse = async (
  options: GeminiStreamOptions
): Promise<AIResponse> => {
  const {
    input,
    history,
    attachments,
    model,
    persona,
    googleSearchEnabled,
    customApiKey,
    signal,
    onChunk,
  } = options;

  const apiKey = resolveApiKey(customApiKey);
  if (!apiKey) {
    throw new Error(
      "Gemini API key is not configured. Add VITE_GEMINI_API_KEY in .env.local or paste your API key in Settings."
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const contents = buildConversationContents(history, input, attachments);
  const systemInstruction = `${PERSONA_PROMPTS[persona]}\n${ACTION_DIRECTIVE}`;

  const runStream = async (
    targetModel: string,
    withSearch: boolean
  ): Promise<{ fullRawText: string; sourceMap: Map<string, GroundingSource> }> => {
    const requestConfig: Record<string, any> = {
      systemInstruction,
      temperature: 0.7,
    };
    if (withSearch) {
      requestConfig.tools = [{ googleSearch: {} }];
    }

    const stream = await ai.models.generateContentStream({
      model: targetModel,
      contents,
      config: requestConfig,
    });

    let fullRawText = "";
    const sourceMap = new Map<string, GroundingSource>();

    for await (const chunk of stream) {
      if (signal?.aborted) {
        break;
      }

      const chunkText = chunk.text || "";
      if (chunkText) {
        fullRawText += chunkText;
      }

      const chunkSources = extractGroundingSources(chunk);
      for (const src of chunkSources) {
        if (!sourceMap.has(src.uri)) {
          sourceMap.set(src.uri, src);
        }
      }

      const { cleanText } = extractActionTag(fullRawText);
      onChunk?.(cleanText, Array.from(sourceMap.values()));
    }

    return { fullRawText, sourceMap };
  };

  try {
    const primaryModel = model || FALLBACK_GEMINI_MODEL;
    const candidates = [
      primaryModel,
      ...FALLBACK_MODEL_CHAIN.filter((m) => m !== primaryModel),
    ];

    let resultData: { fullRawText: string; sourceMap: Map<string, GroundingSource> } | null = null;
    let usedModel = primaryModel;
    let lastError: unknown;

    for (const candidate of candidates) {
      if (signal?.aborted) break;
      try {
        resultData = await runStream(candidate, googleSearchEnabled);
        usedModel = candidate;
        break;
      } catch (err) {
        lastError = err;
        if (googleSearchEnabled && isRetryableModelError(err)) {
          // Google Search Grounding often has separate/0 quota on Free Tier; retry without search tool
          try {
            console.warn(
              `Search grounding quota/availability hit on "${candidate}"; retrying without Google Search tool.`
            );
            resultData = await runStream(candidate, false);
            usedModel = candidate;
            break;
          } catch (noSearchErr) {
            lastError = noSearchErr;
            if (!isRetryableModelError(noSearchErr)) {
              throw noSearchErr;
            }
          }
        } else if (!isRetryableModelError(err)) {
          throw err;
        }
        console.warn(`Model "${candidate}" unavailable or quota-limited; trying next model...`);
      }
    }

    if (!resultData) {
      throw lastError || new Error("No Gemini model was able to complete the request.");
    }

    const { cleanText, action } = extractActionTag(resultData.fullRawText);
    const finalSources = Array.from(resultData.sourceMap.values());

    return {
      message:
        cleanText.trim() ||
        (action.type !== ActionType.NONE
          ? `Done. ${action.type === ActionType.OPEN_URL ? "Opening that for you." : `Searching for ${action.value}.`}`
          : "I couldn't generate a response. Please try again."),
      action: action.type,
      value: action.value,
      sources: finalSources,
      model: usedModel,
    };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
};

// Backwards-compatible non-streaming wrapper if needed
export const processUserMessage = async (
  input: string,
  history: LogEntry[]
): Promise<AIResponse> => {
  return streamGeminiResponse({
    input,
    history,
    model: FALLBACK_GEMINI_MODEL,
    persona: "assistant",
    googleSearchEnabled: false,
  });
};
