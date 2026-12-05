import React, { useState } from 'react';

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-white/10 bg-[#0b1120] shadow-lg">
      <div className="flex items-center justify-between px-3.5 py-2 bg-white/5 border-b border-white/10 text-xs text-slate-300">
        <span className="font-mono-code uppercase tracking-wider text-[11px] text-indigo-300">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/15 text-slate-200 transition-colors"
        >
          {copied ? (
            <>
              <svg className="w-3.5 h-3.5 text-emerald-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" />
              </svg>
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs sm:text-[13px] leading-relaxed font-mono-code text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  // Match links, inline code, bold, italic
  const regex = /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    if (match[2] && match[3]) {
      tokens.push(
        <a
          key={key++}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sky-300 hover:text-sky-200 underline decoration-sky-400/40 underline-offset-2"
        >
          {match[2]}
        </a>
      );
    } else if (match[4]) {
      tokens.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-white/10 text-indigo-200 font-mono-code text-[0.86em]"
        >
          {match[4]}
        </code>
      );
    } else if (match[5]) {
      tokens.push(
        <strong key={key++} className="font-semibold text-white">
          {match[5]}
        </strong>
      );
    } else if (match[6]) {
      tokens.push(
        <em key={key++} className="italic text-slate-200">
          {match[6]}
        </em>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function renderTextSegment(segment: string, keyPrefix: string): React.ReactNode[] {
  const lines = segment.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;

  const flushList = () => {
    if (!listItems) return;
    const Tag = listItems.ordered ? 'ol' : 'ul';
    elements.push(
      <Tag
        key={`${keyPrefix}-list-${elements.length}`}
        className={`my-2 pl-5 space-y-1 text-slate-200 ${
          listItems.ordered ? 'list-decimal' : 'list-disc'
        }`}
      >
        {listItems.items.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInline(item)}
          </li>
        ))}
      </Tag>
    );
    listItems = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushList();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'text-lg font-bold text-white mt-3 mb-1.5 font-space'
          : level === 2
          ? 'text-base font-semibold text-white mt-2.5 mb-1 font-space'
          : 'text-sm font-semibold text-indigo-200 mt-2 mb-1';
      elements.push(
        <div key={`${keyPrefix}-h-${i}`} className={cls}>
          {renderInline(headingMatch[2])}
        </div>
      );
      continue;
    }

    const ulMatch = trimmed.match(/^[-*+]\s+(.*)$/);
    if (ulMatch) {
      if (listItems && listItems.ordered) flushList();
      if (!listItems) listItems = { ordered: false, items: [] };
      listItems.items.push(ulMatch[1]);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (listItems && !listItems.ordered) flushList();
      if (!listItems) listItems = { ordered: true, items: [] };
      listItems.items.push(olMatch[1]);
      continue;
    }

    flushList();

    if (trimmed.startsWith('>')) {
      elements.push(
        <blockquote
          key={`${keyPrefix}-q-${i}`}
          className="my-2 pl-3 border-l-2 border-indigo-400/60 text-slate-300 italic"
        >
          {renderInline(trimmed.replace(/^>\s?/, ''))}
        </blockquote>
      );
      continue;
    }

    elements.push(
      <p key={`${keyPrefix}-p-${i}`} className="leading-relaxed text-slate-100/95 my-1.5">
        {renderInline(line)}
      </p>
    );
  }

  flushList();
  return elements;
}

const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, isStreaming }) => {
  const parts: Array<{ type: 'text' | 'code'; lang?: string; value: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: content.slice(lastIndex, match.index) });
    }
    parts.push({ type: 'code', lang: match[1], value: match[2].replace(/\n$/, '') });
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < content.length) {
    const remaining = content.slice(lastIndex);
    // Handle an unclosed code fence while streaming
    const openFence = remaining.match(/```([a-zA-Z0-9_-]*)\n?([\s\S]*)$/);
    if (openFence && isStreaming) {
      const before = remaining.slice(0, openFence.index);
      if (before) parts.push({ type: 'text', value: before });
      parts.push({ type: 'code', lang: openFence[1], value: openFence[2] });
    } else {
      parts.push({ type: 'text', value: remaining });
    }
  }

  return (
    <div className="text-sm sm:text-[15px] break-words">
      {parts.map((part, idx) =>
        part.type === 'code' ? (
          <CodeBlock key={`code-${idx}`} language={part.lang || ''} code={part.value} />
        ) : (
          <React.Fragment key={`txt-${idx}`}>
            {renderTextSegment(part.value, `seg-${idx}`)}
          </React.Fragment>
        )
      )}
      {isStreaming && (
        <span className="inline-block w-2 h-4 ml-1 align-middle bg-indigo-400 animate-pulse rounded-sm" />
      )}
    </div>
  );
};

export default MarkdownRenderer;

