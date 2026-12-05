import React from 'react';
import { ChatSession } from '../types';

interface HistorySidebarProps {
  sessions: ChatSession[];
  activeSessionId: string;
  isOpen: boolean;
  onCloseMobile: () => void;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  onDeleteSession: (id: string) => void;
}

const HistorySidebar: React.FC<HistorySidebarProps> = ({
  sessions,
  activeSessionId,
  isOpen,
  onCloseMobile,
  onSelectSession,
  onNewChat,
  onDeleteSession,
}) => {
  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 md:hidden"
        />
      )}

      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-72 flex-shrink-0 flex flex-col bg-slate-950/90 md:bg-white/[0.03] backdrop-blur-xl border-r border-white/10 transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0 md:hidden'
        }`}
      >
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-sm font-medium text-white transition-colors"
          >
            <span className="text-lg leading-none">+</span>
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            aria-label="Close sidebar"
          >
            ✕
          </button>
        </div>

        <div className="px-4 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          Conversations
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          {sessions.map((session) => {
            const isActive = session.id === activeSessionId;
            return (
              <div
                key={session.id}
                className={`group flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-white/10 text-white border border-white/15'
                    : 'text-slate-300/80 hover:bg-white/5 hover:text-white border border-transparent'
                }`}
                onClick={() => {
                  onSelectSession(session.id);
                  onCloseMobile();
                }}
              >
                <span className="text-xs opacity-60">💬</span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">{session.title}</div>
                  <div className="text-[10px] text-slate-500">
                    {session.messages.length} msgs
                  </div>
                </div>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(session.id);
                    }}
                    title="Delete chat"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition-all text-xs"
                    aria-label="Delete conversation"
                  >
                    🗑
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-3.5 border-t border-white/10 text-[11px] text-slate-400 flex items-center justify-between">
          <span>AURA v2.0</span>
          <span className="text-indigo-300/80">Gemini AI + 3D</span>
        </div>
      </aside>
    </>
  );
};

export default HistorySidebar;
