import type { ArcNode } from "../types";

export interface TreeBranch {
  node: ArcNode;
  children: TreeBranch[];
}

export function buildTree(nodes: ArcNode[]): TreeBranch[] {
  const byParent = new Map<string | null, ArcNode[]>();
  for (const n of nodes) {
    const key = n.parent_id ?? null;
    const arr = byParent.get(key) ?? [];
    arr.push(n);
    byParent.set(key, arr);
  }
  for (const arr of byParent.values()) {
    arr.sort((a, b) => a.sort_order - b.sort_order);
  }

  function walk(parentId: string | null): TreeBranch[] {
    const list = byParent.get(parentId) ?? [];
    return list.map((node) => ({
      node,
      children: walk(node.id),
    }));
  }

  return walk(null);
}

/**
 * Trace path from root to targetNodeId.
 */
export function tracePathToNode(nodes: ArcNode[], targetNodeId: string | null): ArcNode[] {
  if (!targetNodeId) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const path: ArcNode[] = [];
  let curr = byId.get(targetNodeId);
  const guard = new Set<string>();
  while (curr && !guard.has(curr.id)) {
    guard.add(curr.id);
    path.unshift(curr);
    curr = curr.parent_id ? byId.get(curr.parent_id) : undefined;
  }
  return path;
}

/**
 * Assemble a complete arc from root through the selected node (plus its ordered subtree if a branch/chapter is selected).
 */
export function assembleCompleteArc(nodes: ArcNode[], selectedId: string | null): ArcNode[] {
  if (nodes.length === 0) return [];
  if (!selectedId) {
    // Default: depth-first traversal of first root
    const roots = buildTree(nodes);
    const out: ArcNode[] = [];
    const dfs = (b: TreeBranch) => {
      out.push(b.node);
      b.children.forEach(dfs);
    };
    if (roots[0]) dfs(roots[0]);
    return out;
  }

  const ancestors = tracePathToNode(nodes, selectedId);
  const byParent = new Map<string, ArcNode[]>();
  for (const n of nodes) {
    if (n.parent_id) {
      const arr = byParent.get(n.parent_id) ?? [];
      arr.push(n);
      byParent.set(n.parent_id, arr);
    }
  }
  for (const arr of byParent.values()) {
    arr.sort((a, b) => a.sort_order - b.sort_order);
  }

  const descendants: ArcNode[] = [];
  const visitChildren = (pid: string) => {
    const kids = byParent.get(pid) ?? [];
    for (const k of kids) {
      descendants.push(k);
      visitChildren(k.id);
    }
  };
  visitChildren(selectedId);

  return [...ancestors, ...descendants];
}

export interface CandidatePath {
  leafId: string;
  nodes: ArcNode[];
  label: string;
  wordCount: number;
  allSelected: boolean;
}

export function enumerateCandidatePaths(nodes: ArcNode[]): CandidatePath[] {
  const roots = buildTree(nodes);
  const paths: CandidatePath[] = [];

  function walk(branch: TreeBranch, acc: ArcNode[]) {
    const next = [...acc, branch.node];
    if (branch.children.length === 0) {
      const wordCount = next.reduce(
        (sum, n) => sum + (n.body.trim() ? n.body.trim().split(/\s+/).length : 0),
        0
      );
      paths.push({
        leafId: branch.node.id,
        nodes: next,
        label: next.map((n) => n.title).join(" → "),
        wordCount,
        allSelected: next.every((n) => n.status === "selected"),
      });
      return;
    }
    for (const child of branch.children) {
      walk(child, next);
    }
  }

  for (const r of roots) {
    walk(r, []);
  }
  return paths;
}

export function formatArcAsMarkdown(projectTitle: string, arcNodes: ArcNode[]): string {
  const lines: string[] = [`# ${projectTitle}`, ""];
  for (const n of arcNodes) {
    if (n.level === "arc") {
      lines.push(`## ${n.title}`);
    } else if (n.level === "chapter") {
      lines.push(`### ${n.title}`);
    } else {
      lines.push(`#### ${n.title}`);
    }
    if (n.beat_summary.trim()) {
      lines.push(`> *Beat:* ${n.beat_summary.trim()}`);
    }
    if (n.body.trim()) {
      lines.push("", n.body.trim());
    }
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

export function formatArcAsPlainText(projectTitle: string, arcNodes: ArcNode[]): string {
  const parts: string[] = [projectTitle.toUpperCase(), "=".repeat(projectTitle.length), ""];
  for (const n of arcNodes) {
    if (n.body.trim()) {
      parts.push(n.body.trim(), "");
    } else if (n.beat_summary.trim()) {
      parts.push(`[${n.title}] ${n.beat_summary.trim()}`, "");
    }
  }
  return parts.join("\n").trim() + "\n";
}

export function humanizeNodeRefs(text: string, nodes: ArcNode[]): string {
  let out = text;
  for (const n of nodes) {
    const label = `'${n.title}'`;
    if (out.includes(n.id)) {
      out = out.split(n.id).join(label);
    }
    if (n.id.length >= 8) {
      const short = n.id.slice(0, 8);
      if (out.includes(short)) {
        out = out.split(short).join(label);
      }
    }
  }
  return out;
}
