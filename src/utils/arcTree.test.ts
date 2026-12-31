import { describe, expect, it } from "vitest";
import type { ArcNode } from "../types";
import {
  assembleCompleteArc,
  buildTree,
  enumerateCandidatePaths,
  formatArcAsMarkdown,
  formatArcAsPlainText,
  tracePathToNode,
} from "./arcTree";

const makeNode = (id: string, parent_id: string | null, level: ArcNode["level"], sort_order: number, title: string, body = ""): ArcNode => ({
  id,
  project_id: "p1",
  parent_id,
  level,
  sort_order,
  title,
  beat_summary: `Beat for ${title}`,
  body,
  status: "draft",
  content_hash: "h",
  updated_at: "2026-01-01T00:00:00Z",
});

describe("arcTree utilities", () => {
  const nodes: ArcNode[] = [
    makeNode("arc1", null, "arc", 0, "Main Arc"),
    makeNode("ch1", "arc1", "chapter", 0, "Chapter 1", "Opening prose."),
    makeNode("ch2a", "arc1", "chapter", 1, "Chapter 2A", "Safe path."),
    makeNode("ch2b", "arc1", "chapter", 2, "Chapter 2B", "Risky path."),
    makeNode("ck1", "ch2b", "chunk", 0, "Beat 2B.1", "Everything burns."),
  ];

  it("builds nested tree preserving sort_order", () => {
    const tree = buildTree(nodes);
    expect(tree).toHaveLength(1);
    expect(tree[0].children.map((c) => c.node.id)).toEqual(["ch1", "ch2a", "ch2b"]);
    expect(tree[0].children[2].children[0].node.id).toBe("ck1");
  });

  it("traces root-to-leaf path", () => {
    const path = tracePathToNode(nodes, "ck1");
    expect(path.map((n) => n.id)).toEqual(["arc1", "ch2b", "ck1"]);
  });

  it("assembles complete arc for selected branch and exports markdown/text", () => {
    const arc = assembleCompleteArc(nodes, "ch2b");
    expect(arc.map((n) => n.id)).toEqual(["arc1", "ch2b", "ck1"]);
    const md = formatArcAsMarkdown("My Story", arc);
    expect(md).toContain("# My Story");
    expect(md).toContain("Everything burns.");
    const txt = formatArcAsPlainText("My Story", arc);
    expect(txt).toContain("Risky path.");
    expect(txt).toContain("Everything burns.");
  });

  it("enumerates all multiverse root-to-leaf candidate paths", () => {
    const paths = enumerateCandidatePaths(nodes);
    expect(paths).toHaveLength(3);
    expect(paths.map((p) => p.leafId)).toEqual(["ch1", "ch2a", "ck1"]);
  });
});
