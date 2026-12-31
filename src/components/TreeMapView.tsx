import { Award, GitBranch, Plus, Route, Scissors } from "lucide-react";
import type { ArcNode } from "../types";
import type { TreeBranch } from "../utils/arcTree";

interface TreeMapViewProps {
  tree: TreeBranch[];
  selectedNodeId: string | null;
  tracedIds: Set<string>;
  onSelect: (nodeId: string) => void;
  onAddChild: (parentNode: ArcNode) => void;
  onFork: (nodeId: string) => void;
  onPrune: (node: ArcNode) => void;
  onTraceArc: (nodeId: string) => void;
  onPromoteBest: (leafId: string) => void;
}

const LEVEL_STYLES: Record<ArcNode["level"], string> = {
  arc: "bg-amber-100 text-amber-900 border-amber-300",
  chapter: "bg-stone-200 text-stone-800 border-stone-300",
  chunk: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

function TreeBranchNode({
  branch,
  depth,
  selectedNodeId,
  tracedIds,
  onSelect,
  onAddChild,
  onFork,
  onPrune,
  onTraceArc,
  onPromoteBest,
}: {
  branch: TreeBranch;
  depth: number;
} & Omit<TreeMapViewProps, "tree">) {
  const { node, children } = branch;
  const isSelected = node.id === selectedNodeId;
  const isTraced = tracedIds.has(node.id);
  const isBest = node.status === "selected";
  const isMultiverseSplit = children.length > 1;
  const isLeaf = children.length === 0;

  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div
        onClick={() => onSelect(node.id)}
        className={`group flex flex-col gap-1.5 rounded-xl border p-2.5 cursor-pointer transition-all ${
          isSelected
            ? "border-amber-600 bg-amber-50/80 shadow-sm ring-1 ring-amber-500/40"
            : isBest
            ? "border-emerald-500 bg-emerald-50/40"
            : isTraced
            ? "border-amber-400 bg-white"
            : "border-stone-200 bg-white hover:border-stone-400"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${LEVEL_STYLES[node.level]}`}
            >
              {node.level}
            </span>
            {isBest && (
              <span
                title="Part of the promoted Best Candidate branch"
                className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800"
              >
                <Award className="w-2.5 h-2.5" /> Best
              </span>
            )}
            <span className="truncate text-xs font-semibold text-stone-900">{node.title}</span>
          </div>
          <div
            className="flex items-center gap-1 opacity-85 group-hover:opacity-100 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onAddChild(node)}
              title="Add a new candidate child continuation from this node"
              className="rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700 hover:border-amber-500 hover:text-amber-800 flex items-center gap-0.5"
            >
              <Plus className="w-3 h-3" /> Candidate
            </button>
            <button
              type="button"
              onClick={() => onFork(node.id)}
              title="Fork a sibling alternative branch at this level"
              className="rounded-md border border-stone-200 bg-stone-50 p-1 text-stone-600 hover:border-amber-500 hover:text-amber-800"
            >
              <GitBranch className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onTraceArc(node.id)}
              title="Trace complete arc through this node"
              className="rounded-md border border-stone-200 bg-stone-50 p-1 text-stone-600 hover:border-amber-500 hover:text-amber-800"
            >
              <Route className="w-3 h-3" />
            </button>
            {isLeaf && (
              <button
                type="button"
                onClick={() => onPromoteBest(node.id)}
                title="Promote this branch as Best Candidate"
                className="rounded-md border border-emerald-200 bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100"
              >
                <Award className="w-3 h-3" />
              </button>
            )}
            {depth > 0 && (
              <button
                type="button"
                onClick={() => onPrune(node)}
                title="Send node & children to Boneyard"
                className="rounded-md border border-stone-200 bg-stone-50 p-1 text-stone-500 hover:border-rose-400 hover:text-rose-700"
              >
                <Scissors className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {node.beat_summary && (
          <p className="text-[11px] text-stone-600 line-clamp-2">{node.beat_summary}</p>
        )}
        <div className="flex items-center justify-between text-[10px] text-stone-400">
          <span>{node.body.trim() ? `${node.body.trim().split(/\s+/).length} words` : "No prose yet"}</span>
          {isMultiverseSplit && (
            <span className="font-semibold text-amber-700">{children.length} candidate branches</span>
          )}
        </div>
      </div>

      {children.length > 0 && (
        <div
          className={
            isMultiverseSplit
              ? "ml-3 border-l-2 border-amber-300 pl-3 grid grid-cols-1 xl:grid-cols-2 gap-2.5"
              : "ml-4 border-l-2 border-stone-200 pl-3 flex flex-col gap-2"
          }
        >
          {children.map((child) => (
            <TreeBranchNode
              key={child.node.id}
              branch={child}
              depth={depth + 1}
              selectedNodeId={selectedNodeId}
              tracedIds={tracedIds}
              onSelect={onSelect}
              onAddChild={onAddChild}
              onFork={onFork}
              onPrune={onPrune}
              onTraceArc={onTraceArc}
              onPromoteBest={onPromoteBest}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function TreeMapView(props: TreeMapViewProps) {
  if (props.tree.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500">
        No arc nodes yet. Create a project or add a root arc to begin.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {props.tree.map((branch) => (
        <TreeBranchNode
          key={branch.node.id}
          branch={branch}
          depth={0}
          selectedNodeId={props.selectedNodeId}
          tracedIds={props.tracedIds}
          onSelect={props.onSelect}
          onAddChild={props.onAddChild}
          onFork={props.onFork}
          onPrune={props.onPrune}
          onTraceArc={props.onTraceArc}
          onPromoteBest={props.onPromoteBest}
        />
      ))}
    </div>
  );
}
