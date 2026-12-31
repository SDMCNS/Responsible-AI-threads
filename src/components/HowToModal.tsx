import { X } from "lucide-react";

export function HowToModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-stone-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-stone-900">How to Use Threads</h2>
            <p className="text-xs text-stone-500">Quick-start guide for building, branching, critiquing, and exporting arcs</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-stone-700 leading-relaxed">
          <section className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
            <h3 className="font-bold text-stone-900 mb-1">1. Start a Project &amp; Set Context</h3>
            <p>
              Click <strong>New</strong> to scaffold from a module template (<em>Short Story</em>, <em>Letter</em>,{" "}
              <em>Executive Comm</em>, <em>Speech / Poem</em>, or <em>Blank</em>) or click <strong>Load Sample</strong>{" "}
              to explore <em>The Salt Ledger</em>. Fill in <strong>Narrative Context</strong> (Audience, Tone, Stakes,
              Non-Negotiables) — every AI critique is grounded in this context.
            </p>
          </section>

          <section className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
            <h3 className="font-bold text-stone-900 mb-1">2. Build a Multiverse (Tree Map vs. Layer Outline)</h3>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                <strong>Tree Map:</strong> Shows all parallel branches side-by-side. Click <strong>+ Candidate</strong> on
                any node to add a competing continuation, <strong>Fork</strong> to duplicate a sibling branch, or{" "}
                <strong>+ Chapter / + Arc</strong> in the Multiverse bar to expand your structure freely.
              </li>
              <li>
                <strong>Layer Outline:</strong> Displays the single <em>traced</em> Root → Leaf branch in reading order.
                Switch branches anytime using the <strong>Branch 1 / 2 / 3</strong> pills in the Multiverse bar.
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
            <h3 className="font-bold text-stone-900 mb-1">3. Write &amp; Use Craft Tools (Never Auto-Overwrites)</h3>
            <p>
              Edit any node&apos;s title, level, beat summary, and prose in the center <strong>Node Editor</strong>. Use
              the panel toggle buttons in the top-right to hide the left or right panels for distraction-free writing.
              Highlight any word or sentence and open the <strong>Craft</strong> tab for <strong>Thesaurus</strong>,{" "}
              <strong>Alt. Sentences</strong>, <strong>Grammar Check</strong>, and <strong>Complexity Audit</strong>{" "}
              (with one-click <strong>Copy</strong>).
            </p>
          </section>

          <section className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
            <h3 className="font-bold text-stone-900 mb-1">4. Critique, Compare &amp; Promote Best Candidate</h3>
            <p>
              In the <strong>Critic</strong> tab, run <strong>Critique Arc</strong>, <strong>Compare Branches</strong>,{" "}
              <strong>Score Criteria</strong>, or <strong>Logic &amp; Plot Holes</strong>. Every response includes a{" "}
              <strong>Comfort-Zone Push</strong> and requires your human disposition (<em>Accepted / Rejected / Deferred</em>).
              When ready, click <strong>Promote Best</strong> on a branch to mark it as the winning storyline.
            </p>
          </section>

          <section className="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
            <h3 className="font-bold text-stone-900 mb-1">5. Boneyard &amp; Export</h3>
            <p>
              Prune weak branches to the <strong>Boneyard</strong> (with a cut reason) so nothing is ever lost—restore or
              graft them back anytime. Open <strong>Output</strong> to preview your complete arc and export to{" "}
              <code>.md</code>, <code>.txt</code>, or <code>.json</code>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
