export enum AppState {
  IDLE = 'IDLE',
  LISTENING = 'LISTENING',
  THINKING = 'THINKING',
  TALKING = 'TALKING',
}

export enum ActionType {
  OPEN_URL = 'OPEN_URL',
  SEARCH = 'SEARCH',
  NONE = 'NONE',
}

export type GeminiModelId = string;

export type AssistantPersona = 'assistant' | 'concise' | 'coder' | 'tutor';

export type LayoutMode = 'split' | 'avatar';

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  /** Base64 encoded payload (without data URL prefix) */
  data: string;
  /** Optional preview data URL for images */
  previewUrl?: string;
  /** File size in bytes */
  size: number;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AIAction {
  type: ActionType;
  value: string;
}

export interface AIResponse {
  message: string;
  action: ActionType;
  value: string;
  sources?: GroundingSource[];
  model?: string;
}

export interface LogEntry {
  id: string;
  timestamp: Date;
  type: 'user' | 'ai';
  text: string;
  attachments?: Attachment[];
  action?: AIAction;
  sources?: GroundingSource[];
  isStreaming?: boolean;
  isError?: boolean;
  model?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  messages: LogEntry[];
}

export interface AssistantSettings {
  model: GeminiModelId;
  voiceEnabled: boolean;
  autoListen: boolean;
  googleSearchEnabled: boolean;
  speechRate: number;
  voiceName: string;
  persona: AssistantPersona;
  layoutMode: LayoutMode;
  customApiKey: string;
}

export const DEFAULT_SETTINGS: AssistantSettings = {
  model: 'gemini-3.8-flash',
  voiceEnabled: true,
  autoListen: false,
  googleSearchEnabled: false,
  speechRate: 1.0,
  voiceName: '',
  persona: 'assistant',
  layoutMode: 'split',
  customApiKey: '',
};
