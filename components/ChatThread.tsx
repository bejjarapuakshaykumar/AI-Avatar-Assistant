import React, { useEffect, useRef, useState } from 'react';
import { ActionType, LogEntry } from '../types';
import MarkdownRenderer from './MarkdownRenderer';

interface ChatThreadProps {
  messages: LogEntry[];
  isGenerating: boolean;
  speakingMessageId: string | null;
  onSelectSuggestion: (prompt: string) => void;
  onSpeakMessage: (entry: LogEntry) => void;
  onStopSpeaking: () => void;
  onExecuteAction: (type: ActionType, value: string) => void;
}

const SUGGESTIONS = [
  {
    title: 'Explain a concept',
    prompt: 'Explain how transformers and attention work in AI using a simple analogy.',
    tag: 'Learn',
  },
  {
    title: 'Write & debug code',
    prompt: 'Write a clean React custom hook for debounced search with TypeScript.',
    tag: 'Code',
  },
  {
    title: 'Search the live web',
    prompt: 'What are the biggest breakthroughs in AI and robotics recently?',
    tag: 'Web Search',
  },
  {
    title: 'Control browser',
    prompt: 'Open YouTube for me',
    tag: 'Action',
  },
];

const GeminiSparkle: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className}>
    <path
      d="M12 2C12.3 7.1 16.9 11.7 22 12C16.9 12.3 12.3 16.9 12 22C11.7 16.9 7.1 12.3 2 12C7.1 11.7 11.7 7.1 12 2Z"
      fill="url(#gemini-grad)"
    />
    <defs>
      <linearGradient id="gemini-grad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
        <stop stopColor="#60A5FA" />
        <stop offset="0.5" stopColor="#A78BFA" />
        <stop offset="1" stopColor="#F472B6" />
      </linearGradient>
    </defs>
  </svg>
);

const ChatThread: React.FC<ChatThreadProps> = ({
  messages,
  isGenerating,
  speakingMessageId,
  onSelectSuggestion,
  onSpeakMessage,
  onStopSpeaking,
  onExecuteAction,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const hasUserMessages = messages.some((m) => m.type === 'user');

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5 scroll-smooth">
      {!hasUserMessages && (
        <div className="max-w-2xl mx-auto pt-4 pb-2 space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-indigo-200">
              <GeminiSparkle className="w-3.5 h-3.5" />
              <span>Powered by Google Gemini</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-space font-bold gemini-gradient-text">
              Hello, I&apos;m Aura.
            </h2>
            <p className="text-sm text-slate-300/80">
              Ask anything, upload images or files, talk hands-free with your 3D avatar, or tell me to open sites &amp; search the web.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {SUGGESTIONS.map((s) => (
              <button
                key={s.title}
                type="button"
                onClick={() => onSelectSuggestion(s.prompt)}
                className="group text-left p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-indigo-400/40 transition-all"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-white group-hover:text-indigo-200 transition-colors">
                    {s.title}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-slate-400">
                    {s.tag}
                  </span>
                </div>
                <p className="text-xs text-slate-400 line-clamp-2">{s.prompt}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="max-w-3xl mx-auto space-y-5">
        {messages.map((msg) => {
          const isUser = msg.type === 'user';
          const isSpeakingThis = speakingMessageId === msg.id;

          return (
            <div
              key={msg.id}
              className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500/30 to-purple-500/30 border border-white/15 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <GeminiSparkle className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                  isUser
                    ? 'bg-indigo-600/30 border border-indigo-400/30 text-white rounded-br-sm'
                    : msg.isError
                    ? 'bg-rose-500/10 border border-rose-400/30 text-rose-100 rounded-bl-sm'
                    : 'bg-white/[0.05] border border-white/10 text-slate-100 rounded-bl-sm'
                }`}
              >
                {/* Attachments */}
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2.5">
                    {msg.attachments.map((att) =>
                      att.previewUrl ? (
                        <img
                          key={att.id}
                          src={att.previewUrl}
                          alt={att.name}
                          className="max-h-44 rounded-xl border border-white/15 object-cover"
                        />
                      ) : (
                        <div
                          key={att.id}
                          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/30 border border-white/10 text-xs text-slate-200"
                        >
                          <span>📎</span>
                          <span className="truncate max-w-[160px]">{att.name}</span>
                        </div>
                      )
                    )}
                  </div>
                )}

                {isUser ? (
                  <p className="text-sm sm:text-[15px] whitespace-pre-wrap leading-relaxed">
                    {msg.text}
                  </p>
                ) : (
                  <MarkdownRenderer content={msg.text} isStreaming={msg.isStreaming} />
                )}

                {/* Grounding Sources */}
                {!isUser && msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-white/10">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5 font-semibold">
                      Sources
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.sources.slice(0, 6).map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 hover:bg-indigo-500/20 border border-white/10 hover:border-indigo-400/40 text-[11px] text-sky-200 transition-colors max-w-[220px]"
                          title={src.uri}
                        >
                          <span className="truncate">{src.title}</span>
                          <span className="opacity-60">↗</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Browser Action Pill */}
                {!isUser && msg.action && msg.action.type !== ActionType.NONE && (
                  <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onExecuteAction(msg.action!.type, msg.action!.value)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-xs text-emerald-200 font-medium transition-colors"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <span>
                        {msg.action.type === ActionType.OPEN_URL
                          ? `Open ${msg.action.value}`
                          : `Google Search: "${msg.action.value}"`}
                      </span>
                      <span>↗</span>
                    </button>
                  </div>
                )}

                {/* Message Footer Controls */}
                {!isUser && !msg.isStreaming && msg.text && (
                  <div className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-400">
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.id, msg.text)}
                      className="px-2 py-0.5 rounded-md hover:bg-white/10 hover:text-white transition-colors"
                    >
                      {copiedId === msg.id ? 'Copied ✓' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        isSpeakingThis ? onStopSpeaking() : onSpeakMessage(msg)
                      }
                      className={`px-2 py-0.5 rounded-md transition-colors ${
                        isSpeakingThis
                          ? 'bg-cyan-500/20 text-cyan-200'
                          : 'hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {isSpeakingThis ? 'Stop Voice ■' : 'Listen 🔊'}
                    </button>
                    {msg.model && (
                      <span className="ml-auto text-[10px] text-slate-500 font-mono">
                        {msg.model}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div ref={bottomRef} className="h-2" />
    </div>
  );
};

export default ChatThread;

