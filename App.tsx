import React, { useState, useEffect, useCallback, useRef } from 'react';
import Avatar from './components/Avatar';
import HistorySidebar from './components/HistorySidebar';
import TranscriptBubble from './components/TranscriptBubble';
import ChatThread from './components/ChatThread';
import ComposerBar from './components/ComposerBar';
import CameraModal from './components/CameraModal';
import SettingsModal from './components/SettingsModal';
import MarkdownRenderer from './components/MarkdownRenderer';
import {
  ActionType,
  AppState,
  AssistantSettings,
  Attachment,
  ChatSession,
  DEFAULT_SETTINGS,
  GroundingSource,
  LogEntry,
} from './types';
import { streamGeminiResponse } from './services/geminiService';
import {
  SpeechRecognitionController,
  speakText,
  startListening,
  stopSpeaking,
} from './services/speechService';

const SESSIONS_STORAGE_KEY = 'aura_gemini_sessions_v1';
const SETTINGS_STORAGE_KEY = 'aura_gemini_settings_v6';
const LEGACY_SETTINGS_KEYS = [
  'aura_gemini_settings_v5',
  'aura_gemini_settings_v4',
  'aura_gemini_settings_v3',
  'aura_gemini_settings_v2',
  'aura_gemini_settings_v1',
];

const generateId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function createInitialSession(): ChatSession {
  const now = new Date();
  return {
    id: generateId(),
    title: 'New Conversation',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

const DEPRECATED_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
]);

function loadSettings(): AssistantSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      if (!merged.model || DEPRECATED_MODELS.has(merged.model)) {
        merged.model = DEFAULT_SETTINGS.model;
      }
      return merged;
    }

    // Carry over prior user preferences while applying working model + free-tier search default
    for (const key of LEGACY_SETTINGS_KEYS) {
      const legacyRaw = localStorage.getItem(key);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        return {
          ...DEFAULT_SETTINGS,
          ...legacy,
          model: DEFAULT_SETTINGS.model,
          googleSearchEnabled: false,
        };
      }
    }

    return DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [createInitialSession()];
    const parsed = JSON.parse(raw) as ChatSession[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createInitialSession()];
    }
    return parsed.map((s) => ({
      ...s,
      createdAt: new Date(s.createdAt),
      updatedAt: new Date(s.updatedAt),
      messages: (s.messages || []).map((m) => ({
        ...m,
        timestamp: new Date(m.timestamp),
        isStreaming: false,
      })),
    }));
  } catch {
    return [createInitialSession()];
  }
}

function fileToAttachment(file: File): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      const isImage = file.type.startsWith('image/');
      resolve({
        id: generateId(),
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        data: base64,
        previewUrl: isImage ? result : undefined,
        size: file.size,
      });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const App: React.FC = () => {
  const [settings, setSettings] = useState<AssistantSettings>(loadSettings);
  const [sessions, setSessions] = useState<ChatSession[]>(loadSessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const loaded = loadSessions();
    return loaded[0].id;
  });

  const [avatarState, setAvatarState] = useState<AppState>(AppState.IDLE);
  const [speechPulse, setSpeechPulse] = useState<number>(0);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [pendingAction, setPendingAction] = useState<{ url: string; label: string } | null>(null);

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionController | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const latestTranscriptRef = useRef<string>('');
  const settingsRef = useRef<AssistantSettings>(settings);
  const sessionsRef = useRef<ChatSession[]>(sessions);
  const activeSessionIdRef = useRef<string>(activeSessionId);

  useEffect(() => {
    settingsRef.current = settings;
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    sessionsRef.current = sessions;
    try {
      // Strip heavy base64 payloads from localStorage persistence to stay within quota
      const compactSessions = sessions.slice(0, 20).map((s) => ({
        ...s,
        messages: s.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) => ({
            ...a,
            data: '',
            previewUrl: undefined,
          })),
        })),
      }));
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(compactSessions));
    } catch {
      // ignore quota errors
    }
  }, [sessions]);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      abortControllerRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) || sessions[0];

  const updateSettings = useCallback((partial: Partial<AssistantSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setSpeakingMessageId(null);
    setAvatarState((prev) => (prev === AppState.TALKING ? AppState.IDLE : prev));
  }, []);

  const handleExecuteAction = useCallback((type: ActionType, value: string) => {
    let url = '';
    let label = '';

    if (type === ActionType.OPEN_URL) {
      url = value.startsWith('http') ? value : `https://${value}`;
      try {
        label = `Open ${new URL(url).hostname}`;
      } catch {
        label = 'Open Link';
      }
    } else if (type === ActionType.SEARCH) {
      url = `https://www.google.com/search?q=${encodeURIComponent(value)}`;
      label = `Search "${value}"`;
    }

    if (!url) return;

    try {
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      if (!win || win.closed || typeof win.closed === 'undefined') {
        throw new Error('Popup blocked');
      }
    } catch {
      setPendingAction({ url, label });
    }
  }, []);

  const speakResponse = useCallback(
    (entry: LogEntry, fromVoiceInput: boolean) => {
      const currentSettings = settingsRef.current;
      if (!currentSettings.voiceEnabled || !entry.text.trim()) {
        setAvatarState(AppState.IDLE);
        return;
      }

      setSpeakingMessageId(entry.id);
      setAvatarState(AppState.TALKING);

      speakText(entry.text, {
        rate: currentSettings.speechRate,
        voiceName: currentSettings.voiceName || undefined,
        onStart: () => setAvatarState(AppState.TALKING),
        onWordPulse: () => setSpeechPulse((p) => p + 1),
        onEnd: () => {
          setSpeakingMessageId(null);
          setAvatarState(AppState.IDLE);
          if (fromVoiceInput && settingsRef.current.autoListen) {
            setTimeout(() => {
              activateMicrophoneRef.current();
            }, 250);
          }
        },
      });
    },
    []
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      msgAttachments: Attachment[] = [],
      fromVoiceInput = false
    ) => {
      const trimmed = rawText.trim();
      if (!trimmed && msgAttachments.length === 0) return;

      handleStopSpeaking();
      setPendingAction(null);

      const sessionId = activeSessionIdRef.current;
      const currentSession =
        sessionsRef.current.find((s) => s.id === sessionId) || sessionsRef.current[0];
      const historyBefore = currentSession ? currentSession.messages : [];

      const userEntry: LogEntry = {
        id: generateId(),
        timestamp: new Date(),
        type: 'user',
        text: trimmed || 'Analyze attachment',
        attachments: msgAttachments.length > 0 ? msgAttachments : undefined,
      };

      const aiMsgId = generateId();
      const aiPlaceholder: LogEntry = {
        id: aiMsgId,
        timestamp: new Date(),
        type: 'ai',
        text: '',
        isStreaming: true,
        model: settingsRef.current.model,
      };

      const derivedTitle =
        currentSession.messages.length === 0
          ? (trimmed || msgAttachments[0]?.name || 'New Conversation').slice(0, 40)
          : currentSession.title;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                title: derivedTitle,
                updatedAt: new Date(),
                messages: [...s.messages, userEntry, aiPlaceholder],
              }
            : s
        )
      );

      setIsGenerating(true);
      setAvatarState(AppState.THINKING);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = await streamGeminiResponse({
          input: trimmed,
          history: historyBefore,
          attachments: msgAttachments,
          model: settingsRef.current.model,
          persona: settingsRef.current.persona,
          googleSearchEnabled: settingsRef.current.googleSearchEnabled,
          customApiKey: settingsRef.current.customApiKey,
          signal: controller.signal,
          onChunk: (partialMessage: string, sources: GroundingSource[]) => {
            setSessions((prev) =>
              prev.map((s) =>
                s.id === sessionId
                  ? {
                      ...s,
                      messages: s.messages.map((m) =>
                        m.id === aiMsgId
                          ? { ...m, text: partialMessage, sources }
                          : m
                      ),
                    }
                  : s
              )
            );
          },
        });

        const finalEntry: LogEntry = {
          id: aiMsgId,
          timestamp: new Date(),
          type: 'ai',
          text: result.message,
          action:
            result.action !== ActionType.NONE
              ? { type: result.action, value: result.value }
              : undefined,
          sources: result.sources,
          isStreaming: false,
          model: result.model || settingsRef.current.model,
        };

        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  updatedAt: new Date(),
                  messages: s.messages.map((m) =>
                    m.id === aiMsgId ? finalEntry : m
                  ),
                }
              : s
          )
        );

        setIsGenerating(false);
        abortControllerRef.current = null;

        if (result.action !== ActionType.NONE && result.value) {
          handleExecuteAction(result.action, result.value);
        }

        speakResponse(finalEntry, fromVoiceInput);
      } catch (err: any) {
        const errorMessage =
          err?.message ||
          'Failed to get a response from Gemini. Check your API key and connection.';

        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.id === aiMsgId
                      ? {
                          ...m,
                          text: errorMessage,
                          isStreaming: false,
                          isError: true,
                        }
                      : m
                  ),
                }
              : s
          )
        );
        setIsGenerating(false);
        abortControllerRef.current = null;
        setAvatarState(AppState.IDLE);
      }
    },
    [handleExecuteAction, handleStopSpeaking, speakResponse]
  );

  const activateMicrophone = useCallback(() => {
    if (isGenerating) return;
    handleStopSpeaking();
    setLiveTranscript('');
    latestTranscriptRef.current = '';
    setAvatarState(AppState.LISTENING);

    const controller = startListening(
      (text) => {
        latestTranscriptRef.current = text;
        setLiveTranscript(text);
      },
      () => {
        recognitionRef.current = null;
        const spoken = latestTranscriptRef.current.trim();
        setLiveTranscript('');
        if (spoken) {
          sendMessage(spoken, [], true);
        } else {
          setAvatarState(AppState.IDLE);
        }
      },
      (errMsg) => {
        recognitionRef.current = null;
        setLiveTranscript('');
        setAvatarState(AppState.IDLE);
        console.warn('Mic warning:', errMsg);
      }
    );

    if (controller) {
      recognitionRef.current = controller;
    } else {
      setAvatarState(AppState.IDLE);
    }
  }, [handleStopSpeaking, isGenerating, sendMessage]);

  const activateMicrophoneRef = useRef(activateMicrophone);
  useEffect(() => {
    activateMicrophoneRef.current = activateMicrophone;
  }, [activateMicrophone]);

  const handleMicToggle = useCallback(() => {
    if (avatarState === AppState.LISTENING) {
      recognitionRef.current?.stop();
    } else if (!isGenerating) {
      activateMicrophone();
    }
  }, [activateMicrophone, avatarState, isGenerating]);

  const handleStopGenerating = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsGenerating(false);
    setAvatarState(AppState.IDLE);
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSessionIdRef.current
          ? {
              ...s,
              messages: s.messages.map((m) =>
                m.isStreaming ? { ...m, isStreaming: false } : m
              ),
            }
          : s
      )
    );
  }, []);

  const handleAddAttachments = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files).slice(0, 4);
    try {
      const converted = await Promise.all(fileArray.map(fileToAttachment));
      setAttachments((prev) => [...prev, ...converted].slice(0, 6));
    } catch (e) {
      console.error('Attachment read failed:', e);
    }
  }, []);

  const handleSubmitComposer = useCallback(() => {
    const textToSend = inputText;
    const filesToSend = attachments;
    setInputText('');
    setAttachments([]);
    sendMessage(textToSend, filesToSend, false);
  }, [attachments, inputText, sendMessage]);

  const handleNewChat = useCallback(() => {
    handleStopSpeaking();
    if (isGenerating) handleStopGenerating();
    const fresh = createInitialSession();
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setPendingAction(null);
  }, [handleStopGenerating, handleStopSpeaking, isGenerating]);

  const handleDeleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (remaining.length === 0) {
          const fresh = createInitialSession();
          setActiveSessionId(fresh.id);
          return [fresh];
        }
        if (activeSessionId === id) {
          setActiveSessionId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeSessionId]
  );

  const latestAiMessage = [...activeSession.messages]
    .reverse()
    .find((m) => m.type === 'ai');

  return (
    <div className="h-screen w-screen bg-[#070b14] text-white flex overflow-hidden font-inter relative">
      {/* Ambient Gemini Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute -top-24 left-1/4 w-[28rem] h-[28rem] bg-blue-600/15 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-[28rem] h-[28rem] bg-purple-600/15 rounded-full blur-[120px]" />
      </div>

      {/* Collapsible Sidebar */}
      <HistorySidebar
        sessions={sessions}
        activeSessionId={activeSession.id}
        isOpen={isSidebarOpen}
        onCloseMobile={() => setIsSidebarOpen(false)}
        onSelectSession={(id) => {
          handleStopSpeaking();
          setActiveSessionId(id);
        }}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
      />

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Top Bar */}
        <header className="h-14 px-4 sm:px-6 border-b border-white/10 bg-slate-950/50 backdrop-blur-md flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen((v) => !v)}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
              title="Toggle sidebar"
              aria-label="Toggle sidebar"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-space font-bold text-lg sm:text-xl tracking-tight">
                AURA
              </h1>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-indigo-200 transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                <span>{settings.model}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Layout Mode Switcher */}
            <div className="flex items-center p-0.5 rounded-xl bg-white/5 border border-white/10 text-xs">
              <button
                type="button"
                onClick={() => updateSettings({ layoutMode: 'split' })}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  settings.layoutMode === 'split'
                    ? 'bg-indigo-500 text-white font-medium'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Chat + Avatar
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ layoutMode: 'avatar' })}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  settings.layoutMode === 'avatar'
                    ? 'bg-indigo-500 text-white font-medium'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Avatar Stage
              </button>
            </div>

            {/* Quick Voice Mute Toggle */}
            <button
              type="button"
              onClick={() => {
                if (settings.voiceEnabled) handleStopSpeaking();
                updateSettings({ voiceEnabled: !settings.voiceEnabled });
              }}
              title={settings.voiceEnabled ? 'Voice output enabled' : 'Voice output muted'}
              className={`p-2 rounded-xl border transition-colors ${
                settings.voiceEnabled
                  ? 'bg-cyan-500/15 border-cyan-400/30 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
              aria-label="Toggle voice output"
            >
              {settings.voiceEnabled ? '🔊' : '🔇'}
            </button>

            {/* Settings Button */}
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              title="Settings"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-colors"
              aria-label="Open settings"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
          </div>
        </header>

        {/* Body */}
        {settings.layoutMode === 'split' ? (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
            {/* Avatar Stage Pane */}
            <div className="lg:w-80 xl:w-96 flex-shrink-0 border-b lg:border-b-0 lg:border-r border-white/10 bg-white/[0.015] flex flex-col items-center justify-center py-3 lg:py-6 px-4 relative">
              <Avatar
                state={avatarState}
                speechPulse={speechPulse}
                compact={true}
              />

              <p className="hidden lg:block mt-4 text-center text-xs text-slate-400 max-w-[230px]">
                Drag to rotate Aura • Use mic for voice or type below like Gemini
              </p>

              {/* Quick Hands-Free toggle pill */}
              <button
                type="button"
                onClick={() => updateSettings({ autoListen: !settings.autoListen })}
                className={`mt-3 px-3 py-1 rounded-full text-[11px] border transition-colors ${
                  settings.autoListen
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {settings.autoListen ? 'Hands-Free Loop: ON' : 'Hands-Free Loop: OFF'}
              </button>
            </div>

            {/* Gemini Chat Pane */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0">
              <ChatThread
                messages={activeSession.messages}
                isGenerating={isGenerating}
                speakingMessageId={speakingMessageId}
                onSelectSuggestion={(prompt) => sendMessage(prompt, [], false)}
                onSpeakMessage={(entry) => speakResponse(entry, false)}
                onStopSpeaking={handleStopSpeaking}
                onExecuteAction={handleExecuteAction}
              />

              {pendingAction && (
                <div className="flex justify-center pb-2">
                  <button
                    type="button"
                    onClick={() => {
                      window.open(pendingAction.url, '_blank', 'noopener,noreferrer');
                      setPendingAction(null);
                    }}
                    className="px-4 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold shadow-lg transition-colors"
                  >
                    {pendingAction.label} ↗
                  </button>
                </div>
              )}

              <ComposerBar
                inputText={inputText}
                onChangeInput={setInputText}
                attachments={attachments}
                onAddAttachments={handleAddAttachments}
                onRemoveAttachment={(id) =>
                  setAttachments((prev) => prev.filter((a) => a.id !== id))
                }
                onSubmit={handleSubmitComposer}
                onStopGenerating={handleStopGenerating}
                onStopSpeaking={handleStopSpeaking}
                onMicToggle={handleMicToggle}
                onOpenCamera={() => setIsCameraOpen(true)}
                appState={avatarState}
                liveTranscript={liveTranscript}
                isGenerating={isGenerating}
                googleSearchEnabled={settings.googleSearchEnabled}
                onToggleGoogleSearch={() =>
                  updateSettings({ googleSearchEnabled: !settings.googleSearchEnabled })
                }
              />
            </div>
          </div>
        ) : (
          /* Full Avatar Stage Mode */
          <div className="flex-1 flex flex-col justify-between min-h-0 overflow-hidden">
            <div className="flex-1 flex flex-col items-center justify-center px-4 py-4 overflow-y-auto gap-4">
              <TranscriptBubble
                text={liveTranscript}
                isListening={avatarState === AppState.LISTENING}
              />

              <Avatar
                state={avatarState}
                speechPulse={speechPulse}
                compact={false}
              />

              {latestAiMessage && (
                <div className="w-full max-w-2xl max-h-48 overflow-y-auto rounded-2xl bg-white/[0.04] border border-white/10 px-5 py-3.5 backdrop-blur-md">
                  <MarkdownRenderer
                    content={latestAiMessage.text}
                    isStreaming={latestAiMessage.isStreaming}
                  />
                </div>
              )}

              {pendingAction && (
                <button
                  type="button"
                  onClick={() => {
                    window.open(pendingAction.url, '_blank', 'noopener,noreferrer');
                    setPendingAction(null);
                  }}
                  className="px-5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-bold shadow-lg transition-colors"
                >
                  {pendingAction.label} ↗
                </button>
              )}
            </div>

            <ComposerBar
              inputText={inputText}
              onChangeInput={setInputText}
              attachments={attachments}
              onAddAttachments={handleAddAttachments}
              onRemoveAttachment={(id) =>
                setAttachments((prev) => prev.filter((a) => a.id !== id))
              }
              onSubmit={handleSubmitComposer}
              onStopGenerating={handleStopGenerating}
              onStopSpeaking={handleStopSpeaking}
              onMicToggle={handleMicToggle}
              onOpenCamera={() => setIsCameraOpen(true)}
              appState={avatarState}
              liveTranscript={liveTranscript}
              isGenerating={isGenerating}
              googleSearchEnabled={settings.googleSearchEnabled}
              onToggleGoogleSearch={() =>
                updateSettings({ googleSearchEnabled: !settings.googleSearchEnabled })
              }
            />
          </div>
        )}
      </div>

      {/* Modals */}
      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(att) => setAttachments((prev) => [...prev, att].slice(0, 6))}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        onUpdate={updateSettings}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
};

export default App;
