import { X } from "lucide-react";

export function AboutModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-stone-900">About Responsible.ai — Threads (v0.1)</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-stone-600 leading-relaxed">
          <strong>Threads</strong> is a local-first narrative engine in the <strong>Responsible.ai</strong> suite.
          Every project, layered arc tree, AI challenge disposition, and Boneyard archive is auto-saved to SQLite
          (<code>threads.sqlite</code>) with hash-chained audit logging.
        </p>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <strong>Non-Ghostwriting Guarantee:</strong> The AI Critic &amp; Challenger never writes prose for you.
          It critiques structure, compares competing branches, scores against your rubric, and always delivers a
          <strong> Comfort-Zone Push</strong>—while you retain full authorship and final disposition.
        </div>
      </div>
    </div>
  );
}
