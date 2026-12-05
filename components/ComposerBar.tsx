import React, { useRef } from 'react';
import { AppState, Attachment } from '../types';

interface ComposerBarProps {
  inputText: string;
  onChangeInput: (val: string) => void;
  attachments: Attachment[];
  onAddAttachments: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onSubmit: () => void;
  onStopGenerating: () => void;
  onStopSpeaking: () => void;
  onMicToggle: () => void;
  onOpenCamera: () => void;
  appState: AppState;
  liveTranscript: string;
  isGenerating: boolean;
  googleSearchEnabled: boolean;
  onToggleGoogleSearch: () => void;
}

const ComposerBar: React.FC<ComposerBarProps> = ({
  inputText,
  onChangeInput,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  onSubmit,
  onStopGenerating,
  onStopSpeaking,
  onMicToggle,
  onOpenCamera,
  appState,
  liveTranscript,
  isGenerating,
  googleSearchEnabled,
  onToggleGoogleSearch,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating && (inputText.trim() || attachments.length > 0)) {
        onSubmit();
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.files;
    if (items && items.length > 0) {
      onAddAttachments(items);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer?.files?.length) {
      onAddAttachments(e.dataTransfer.files);
    }
  };

  const isListening = appState === AppState.LISTENING;
  const isTalking = appState === AppState.TALKING;
  const canSend = !isGenerating && (inputText.trim().length > 0 || attachments.length > 0);

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className="w-full max-w-3xl mx-auto px-3 sm:px-6 pb-4 pt-2 relative z-30"
    >
      {/* Live voice transcript preview */}
      {isListening && (
        <div className="mb-2.5 px-4 py-2 rounded-2xl bg-rose-500/15 border border-rose-400/30 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400 animate-ping flex-shrink-0" />
            <span className="text-sm text-rose-100 truncate">
              {liveTranscript ? `"${liveTranscript}"` : 'Listening... Speak now'}
            </span>
          </div>
          <button
            type="button"
            onClick={onMicToggle}
            className="text-xs px-2.5 py-1 rounded-lg bg-rose-500/30 hover:bg-rose-500/50 text-white flex-shrink-0"
          >
            Done
          </button>
        </div>
      )}

      {/* Main Composer Card */}
      <div className="rounded-3xl bg-slate-900/85 backdrop-blur-xl border border-white/15 focus-within:border-indigo-400/60 shadow-2xl transition-colors p-2.5 sm:p-3">
        {/* Pending Attachments */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-2 pb-2.5 mb-2 border-b border-white/10">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative group flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl p-1.5 pr-7"
              >
                {att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="w-10 h-10 rounded-lg object-cover"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-indigo-500/20 flex items-center justify-center text-sm">
                    📄
                  </div>
                )}
                <div className="max-w-[120px]">
                  <div className="text-xs text-white truncate">{att.name}</div>
                  <div className="text-[10px] text-slate-400">
                    {Math.max(1, Math.round(att.size / 1024))} KB
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="absolute right-1.5 top-1.5 w-5 h-5 rounded-full bg-black/60 hover:bg-rose-500 text-white text-[11px] flex items-center justify-center transition-colors"
                  aria-label={`Remove ${att.name}`}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={inputText}
          onChange={(e) => {
            onChangeInput(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = `${Math.min(e.target.scrollHeight, 150)}px`;
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder="Ask Aura anything, paste an image, or say 'Open YouTube'..."
          className="w-full bg-transparent px-3 py-1.5 text-sm sm:text-[15px] text-white placeholder-slate-400 resize-none focus:outline-none max-h-[150px]"
        />

        <div className="flex items-center justify-between gap-2 pt-1.5 px-1">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,application/pdf,text/*,.json,.md,.ts,.tsx,.js,.py,.csv"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  onAddAttachments(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image or file"
              className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Attach file"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.32m.009-.01l-.01.01m5.699-9.941l-7.81 7.81a1.5 1.5 0 002.112 2.13" />
              </svg>
            </button>

            <button
              type="button"
              onClick={onOpenCamera}
              title="Take a photo with camera"
              className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Open camera"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
              </svg>
            </button>

            <button
              type="button"
              onClick={onToggleGoogleSearch}
              title="Toggle Google Search Grounding"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs border transition-colors ${
                googleSearchEnabled
                  ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <span>🌐</span>
              <span className="hidden sm:inline">Search</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isTalking && (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="px-3 py-1.5 rounded-full bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs text-cyan-200 transition-colors"
              >
                Mute Voice
              </button>
            )}

            <button
              type="button"
              onClick={onMicToggle}
              title={isListening ? 'Stop listening' : 'Speak with Aura'}
              className={`p-2.5 rounded-full transition-all ${
                isListening
                  ? 'bg-rose-500 text-white shadow-[0_0_20px_rgba(244,63,94,0.5)] scale-105'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
              aria-label={isListening ? 'Stop listening' : 'Start voice input'}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
              </svg>
            </button>

            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGenerating}
                title="Stop generating"
                className="p-2.5 rounded-full bg-rose-500/80 hover:bg-rose-500 text-white transition-colors"
                aria-label="Stop generating"
              >
                <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                  <rect x="5" y="5" width="10" height="10" rx="1.5" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSend}
                onClick={() => {
                  onSubmit();
                  if (textareaRef.current) textareaRef.current.style.height = 'auto';
                }}
                title="Send message"
                className="p-2.5 rounded-full bg-indigo-500 hover:bg-indigo-400 disabled:bg-white/10 disabled:text-white/30 text-white transition-all"
                aria-label="Send message"
              >
                <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M3.105 2.289a.75.75 0 00-.826.95l1.414 4.925A1.5 1.5 0 005.135 9.25h6.115a.75.75 0 010 1.5H5.135a1.5 1.5 0 00-1.442 1.086l-1.414 4.926a.75.75 0 00.826.95 28.896 28.896 0 0015.293-7.154.75.75 0 000-1.115A28.897 28.897 0 003.105 2.289z" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ComposerBar;

