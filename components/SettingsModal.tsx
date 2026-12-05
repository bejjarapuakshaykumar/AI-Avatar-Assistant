import React, { useEffect, useState } from 'react';
import {
  AssistantPersona,
  AssistantSettings,
  GeminiModelId,
} from '../types';
import { getAvailableVoices } from '../services/speechService';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AssistantSettings;
  onUpdate: (partial: Partial<AssistantSettings>) => void;
  onClose: () => void;
}

const MODELS: Array<{ id: GeminiModelId; label: string; desc: string }> = [
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    desc: 'Verified working — fast, multimodal & reliable on your key',
  },
  {
    id: 'gemini-flash-latest',
    label: 'Gemini Flash Latest',
    desc: 'Verified working — always tracks latest Flash release',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    desc: 'Verified working — ultra-fast lightweight replies',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    desc: 'Verified working — high-capability Gemini 4 model',
  },
];

const PERSONAS: Array<{ id: AssistantPersona; label: string; desc: string }> = [
  { id: 'assistant', label: 'Gemini Assistant', desc: 'Balanced, detailed Markdown answers' },
  { id: 'concise', label: 'Voice Concise', desc: 'Short, natural replies for hands-free voice' },
  { id: 'coder', label: 'Code Expert', desc: 'Engineering focus & clean code blocks' },
  { id: 'tutor', label: 'Patient Tutor', desc: 'Step-by-step explanations & examples' },
];

const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onUpdate,
  onClose,
}) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const loadVoices = () => setVoices(getAvailableVoices());
    loadVoices();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const hasEnvKey = Boolean(import.meta.env.VITE_GEMINI_API_KEY);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border border-white/15 bg-slate-900/95 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h3 className="font-space font-semibold text-lg text-white">Aura & Gemini Settings</h3>
            <p className="text-xs text-slate-400">Customize model, search grounding, voice, and persona</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close settings"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
          {/* Model Selection */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-400 mb-2.5 font-semibold">
              Gemini Model
            </label>
            <div className="grid gap-2">
              {MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdate({ model: m.id })}
                  className={`text-left px-3.5 py-2.5 rounded-xl border transition-all ${
                    settings.model === m.id
                      ? 'bg-indigo-500/20 border-indigo-400/60 text-white'
                      : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="font-medium">{m.label}</div>
                  <div className="text-xs text-slate-400">{m.desc}</div>
                </button>
              ))}
            </div>
            <div className="mt-2.5">
              <input
                type="text"
                value={settings.model}
                onChange={(e) => onUpdate({ model: e.target.value.trim() || 'gemini-3.8-flash' })}
                placeholder="Or enter a custom Gemini model ID (e.g. gemini-3.8-flash)"
                className="w-full rounded-xl bg-slate-800/80 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400 font-mono"
              />
            </div>
          </div>

          {/* Persona */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-400 mb-2.5 font-semibold">
              Response Style
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PERSONAS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onUpdate({ persona: p.id })}
                  className={`text-left px-3 py-2.5 rounded-xl border transition-all ${
                    settings.persona === p.id
                      ? 'bg-purple-500/20 border-purple-400/60 text-white'
                      : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="font-medium">{p.label}</div>
                  <div className="text-[11px] text-slate-400">{p.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-3">
            <label className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
              <div>
                <div className="font-medium text-white">Google Search Grounding</div>
                <div className="text-xs text-slate-400">Let Gemini search the web for up-to-date facts & citations</div>
              </div>
              <input
                type="checkbox"
                checked={settings.googleSearchEnabled}
                onChange={(e) => onUpdate({ googleSearchEnabled: e.target.checked })}
                className="w-4 h-4 accent-indigo-500"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
              <div>
                <div className="font-medium text-white">Avatar Voice Output (TTS)</div>
                <div className="text-xs text-slate-400">Have Aura speak responses aloud with animated avatar motion</div>
              </div>
              <input
                type="checkbox"
                checked={settings.voiceEnabled}
                onChange={(e) => onUpdate({ voiceEnabled: e.target.checked })}
                className="w-4 h-4 accent-indigo-500"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
              <div>
                <div className="font-medium text-white">Hands-Free Auto-Listen</div>
                <div className="text-xs text-slate-400">Automatically listen again after Aura finishes speaking</div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoListen}
                onChange={(e) => onUpdate({ autoListen: e.target.checked })}
                className="w-4 h-4 accent-indigo-500"
              />
            </label>
          </div>

          {/* Voice & Rate */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5 font-semibold">
                Avatar Voice
              </label>
              <select
                value={settings.voiceName}
                onChange={(e) => onUpdate({ voiceName: e.target.value })}
                className="w-full rounded-xl bg-slate-800 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
              >
                <option value="">Auto (Best English Voice)</option>
                {voices.map((v) => (
                  <option key={`${v.name}-${v.lang}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5 font-semibold">
                Speech Speed ({settings.speechRate.toFixed(2)}x)
              </label>
              <input
                type="range"
                min={0.75}
                max={1.5}
                step={0.05}
                value={settings.speechRate}
                onChange={(e) => onUpdate({ speechRate: parseFloat(e.target.value) })}
                className="w-full accent-indigo-500 mt-2"
              />
            </div>
          </div>

          {/* API Key override */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5 font-semibold">
              Gemini API Key Override (Optional)
            </label>
            <input
              type="password"
              value={settings.customApiKey}
              onChange={(e) => onUpdate({ customApiKey: e.target.value })}
              placeholder={
                hasEnvKey
                  ? 'Using VITE_GEMINI_API_KEY from .env.local (override here if needed)'
                  : 'Paste your Gemini API key (AIza...)'
              }
              className="w-full rounded-xl bg-slate-800/80 border border-white/15 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
            />
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-white/10 bg-white/[0.02] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-sm font-medium bg-indigo-500 hover:bg-indigo-400 text-white transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;

