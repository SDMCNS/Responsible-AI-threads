import { useState } from "react";
import { Copy, Download, X } from "lucide-react";

interface MarkdownPreviewModalProps {
  title: string;
  markdown: string;
  onDownloadMd: () => void;
  onClose: () => void;
}

function renderInline(text: string): React.ReactNode[] {
  // Simple, safe inline formatter for **bold**, *italic*, and `code`
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-stone-900">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={i} className="italic">
          {tok.slice(1, -1)}
        </em>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code key={i} className="rounded bg-stone-100 px-1 py-0.5 font-mono text-[0.85em] text-stone-800">
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function RenderedMarkdown({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let paraBuffer: string[] = [];

  const flushPara = (key: string) => {
    if (paraBuffer.length === 0) return;
    const text = paraBuffer.join(" ").trim();
    if (text) {
      blocks.push(
        <p key={key} className="text-sm leading-relaxed text-stone-800">
          {renderInline(text)}
        </p>
      );
    }
    paraBuffer = [];
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara(`p-${idx}`);
      return;
    }
    if (trimmed.startsWith("# ")) {
      flushPara(`p-${idx}`);
      blocks.push(
        <h1 key={`h1-${idx}`} className="text-2xl font-bold tracking-tight text-stone-950 border-b border-stone-200 pb-2">
          {renderInline(trimmed.slice(2))}
        </h1>
      );
      return;
    }
    if (trimmed.startsWith("## ")) {
      flushPara(`p-${idx}`);
      blocks.push(
        <h2 key={`h2-${idx}`} className="mt-4 text-xl font-bold text-stone-900">
          {renderInline(trimmed.slice(3))}
        </h2>
      );
      return;
    }
    if (trimmed.startsWith("### ")) {
      flushPara(`p-${idx}`);
      blocks.push(
        <h3 key={`h3-${idx}`} className="mt-3 text-base font-bold text-stone-900">
          {renderInline(trimmed.slice(4))}
        </h3>
      );
      return;
    }
    if (trimmed.startsWith("#### ")) {
      flushPara(`p-${idx}`);
      blocks.push(
        <h4 key={`h4-${idx}`} className="mt-2 text-sm font-semibold uppercase tracking-wide text-stone-600">
          {renderInline(trimmed.slice(5))}
        </h4>
      );
      return;
    }
    if (trimmed.startsWith("> ")) {
      flushPara(`p-${idx}`);
      blocks.push(
        <blockquote
          key={`bq-${idx}`}
          className="border-l-3 border-amber-400 bg-amber-50/60 px-3 py-1.5 text-xs text-stone-700 rounded-r-lg"
        >
          {renderInline(trimmed.slice(2))}
        </blockquote>
      );
      return;
    }
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      flushPara(`p-${idx}`);
      blocks.push(
        <div key={`li-${idx}`} className="flex gap-2 pl-2 text-sm text-stone-800">
          <span className="text-stone-400">•</span>
          <span>{renderInline(trimmed.slice(2))}</span>
        </div>
      );
      return;
    }
    paraBuffer.push(trimmed);
  });
  flushPara("p-end");

  return <div className="space-y-3">{blocks}</div>;
}

export function MarkdownPreviewModal({
  title,
  markdown,
  onDownloadMd,
  onClose,
}: MarkdownPreviewModalProps) {
  const [rawMode, setRawMode] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl border border-stone-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-stone-900">Arc Markdown View — {title}</h2>
            <p className="text-xs text-stone-500">Formatted reading view of the currently selected Complete Arc</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5">
              <button
                type="button"
                onClick={() => setRawMode(false)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  !rawMode ? "bg-white text-stone-900 shadow-xs" : "text-stone-600"
                }`}
              >
                Rendered
              </button>
              <button
                type="button"
                onClick={() => setRawMode(true)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  rawMode ? "bg-white text-stone-900 shadow-xs" : "text-stone-600"
                }`}
              >
                Raw
              </button>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:border-amber-500"
            >
              <Copy className="h-3.5 w-3.5" /> {copied ? "Copied!" : "Copy"}
            </button>
            <button
              type="button"
              onClick={onDownloadMd}
              className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-stone-800"
            >
              <Download className="h-3.5 w-3.5" /> .md
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-7 py-6">
          {rawMode ? (
            <pre className="whitespace-pre-wrap rounded-xl border border-stone-200 bg-stone-50 p-4 font-mono text-xs leading-relaxed text-stone-800">
              {markdown}
            </pre>
          ) : (
            <RenderedMarkdown markdown={markdown} />
          )}
        </div>
      </div>
    </div>
  );
}
