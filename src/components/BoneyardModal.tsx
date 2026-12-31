import { useState } from "react";
import { RotateCcw, Search, Trash2, X } from "lucide-react";
import type { BoneyardEntry } from "../types";

interface BoneyardModalProps {
  entries: BoneyardEntry[];
  selectedNodeTitle: string | null;
  onRestoreOriginal: (boneyardId: string) => void;
  onGraftToSelected: (boneyardId: string) => void;
  onPurge: (boneyardId: string) => void;
  onClose: () => void;
}

export function BoneyardModal({
  entries,
  selectedNodeTitle,
  onRestoreOriginal,
  onGraftToSelected,
  onPurge,
  onClose,
}: BoneyardModalProps) {
  const [query, setQuery] = useState("");
  const filtered = entries.filter((e) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      e.root_title.toLowerCase().includes(q) ||
      e.cut_reason.toLowerCase().includes(q) ||
      e.subtree_nodes.some((n) => n.body.toLowerCase().includes(q) || n.beat_summary.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-stone-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-stone-900">Boneyard ({entries.length})</h2>
            <p className="text-xs text-stone-500">
              Pruned branches, chapters, and chunks are preserved here. Restore or graft them back anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="border-b border-stone-100 px-5 py-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pruned titles, cut reasons, or prose..."
              className="w-full rounded-lg border border-stone-200 bg-stone-50 pl-9 pr-3 py-1.5 text-sm text-stone-900 outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 p-8 text-center text-sm text-stone-500">
              {entries.length === 0 ? "The Boneyard is empty." : "No Boneyard items match your search."}
            </div>
          ) : (
            filtered.map((entry) => (
              <div key={entry.id} className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-stone-700">
                        {entry.root_level}
                      </span>
                      <span className="text-sm font-semibold text-stone-900">{entry.root_title}</span>
                      <span className="text-xs text-stone-400">({entry.subtree_nodes.length} node{entry.subtree_nodes.length === 1 ? "" : "s"})</span>
                    </div>
                    <p className="mt-1 text-xs text-stone-600">
                      <strong>Cut reason:</strong> {entry.cut_reason || "No reason recorded"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestoreOriginal(entry.id)}
                      className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-amber-500 hover:text-amber-800 flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </button>
                    {selectedNodeTitle && (
                      <button
                        type="button"
                        onClick={() => onGraftToSelected(entry.id)}
                        title={`Graft onto "${selectedNodeTitle}"`}
                        className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                      >
                        Graft to Selected
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onPurge(entry.id)}
                      title="Permanently purge from Boneyard"
                      className="rounded-lg border border-stone-200 bg-white p-1.5 text-stone-400 hover:border-rose-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {entry.subtree_nodes[0]?.body && (
                  <p className="rounded-lg border border-stone-200 bg-white p-2.5 text-xs text-stone-600 line-clamp-3">
                    {entry.subtree_nodes[0].body}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
