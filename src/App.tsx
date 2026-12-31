import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  Award,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileText,
  Flame,
  FolderPlus,
  GitBranch,
  HelpCircle,
  History,
  Info,
  Layers,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Scale,
  Scissors,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AboutModal } from "./components/AboutModal";
import { AiSettingsModal } from "./components/AiSettingsModal";
import { BoneyardModal } from "./components/BoneyardModal";
import { HowToModal } from "./components/HowToModal";
import { MarkdownPreviewModal } from "./components/MarkdownPreviewModal";
import { NewProjectModal } from "./components/NewProjectModal";
import { TooltipHint } from "./components/TooltipHint";
import { TreeMapView } from "./components/TreeMapView";
import { api } from "./services/tauriApi";
import type {
  AiSettings,
  ArcNode,
  CraftResponse,
  ModuleTemplate,
  NarrativeContext,
  ProjectBundle,
  ProjectSummary,
} from "./types";
import {
  assembleCompleteArc,
  buildTree,
  enumerateCandidatePaths,
  formatArcAsMarkdown,
  formatArcAsPlainText,
  humanizeNodeRefs,
  tracePathToNode,
} from "./utils/arcTree";
import { analyzeLocalCraft } from "./utils/craftMetrics";

function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const [templates, setTemplates] = useState<ModuleTemplate[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [bundle, setBundle] = useState<ProjectBundle | null>(null);
  const [aiSettings, setAiSettings] = useState<AiSettings>({
    provider: "lm_studio",
    lm_studio_url: "http://127.0.0.1:1234",
    lm_studio_model: "",
    gemini_model: "gemini-2.5-flash",
    has_gemini_key: false,
  });

  const [viewTab, setViewTab] = useState<"tree" | "outline" | "audit">("tree");
  const [rightTab, setRightTab] = useState<"critic" | "craft" | "rubric" | "export">("critic");
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [contextOpen, setContextOpen] = useState(true);

  const [craftFocusText, setCraftFocusText] = useState("");
  const [craftResult, setCraftResult] = useState<CraftResponse | null>(null);
  const [craftBusy, setCraftBusy] = useState(false);

  const [showNewProject, setShowNewProject] = useState(false);
  const [showBoneyard, setShowBoneyard] = useState(false);
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const [showMarkdownModal, setShowMarkdownModal] = useState(false);
  const [showAbout, setShowAbout] = useState(false);

  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveLabel, setSaveLabel] = useState("Auto-saved");

  // Local draft state for the selected node & context
  const [nodeTitle, setNodeTitle] = useState("");
  const [nodeBeat, setNodeBeat] = useState("");
  const [nodeBody, setNodeBody] = useState("");
  const [nodeStatus, setNodeStatus] = useState<ArcNode["status"]>("draft");
  const [nodeLevel, setNodeLevel] = useState<ArcNode["level"]>("chunk");

  const [projectTitle, setProjectTitle] = useState("");
  const [ctxDraft, setCtxDraft] = useState<NarrativeContext>({
    form_type: "story",
    audience: "",
    tone_voice: "",
    stakes: "",
    themes: "",
    non_negotiables: "",
    notes: "",
  });

  const [newCritName, setNewCritName] = useState("");
  const [newCritDesc, setNewCritDesc] = useState("");
  const [rationales, setRationales] = useState<Record<string, string>>({});

  const refreshProjectsAndLoad = useCallback(async (targetId?: string) => {
    const [tpls, list, settings] = await Promise.all([
      api.getTemplates(),
      api.listProjects(),
      api.getAiSettings(),
    ]);
    setTemplates(tpls);
    setProjects(list);
    setAiSettings(settings);

    const idToLoad = targetId ?? list[0]?.id;
    if (idToLoad) {
      const loaded = await api.loadProject(idToLoad);
      setBundle(loaded);
      setSelectedNodeId(loaded.project.active_leaf_id ?? loaded.nodes[0]?.id ?? null);
    }
  }, []);

  useEffect(() => {
    refreshProjectsAndLoad().catch((err) => setErrorMsg(String(err)));
  }, [refreshProjectsAndLoad]);

  // Sync local editor state when bundle or selectedNodeId changes
  const selectedNode = useMemo(
    () => bundle?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [bundle, selectedNodeId]
  );

  useEffect(() => {
    if (bundle) {
      setProjectTitle(bundle.project.title);
      setCtxDraft(bundle.project.context);
    }
  }, [bundle?.project.id, bundle?.project.updated_at]);

  useEffect(() => {
    if (selectedNode) {
      setNodeTitle(selectedNode.title);
      setNodeBeat(selectedNode.beat_summary);
      setNodeBody(selectedNode.body);
      setNodeStatus(selectedNode.status);
      setNodeLevel(selectedNode.level);
    }
  }, [selectedNode?.id]);

  const tree = useMemo(() => buildTree(bundle?.nodes ?? []), [bundle?.nodes]);
  const candidatePaths = useMemo(
    () => enumerateCandidatePaths(bundle?.nodes ?? []),
    [bundle?.nodes]
  );
  const activeArcNodes = useMemo(
    () => assembleCompleteArc(bundle?.nodes ?? [], bundle?.project.active_leaf_id ?? selectedNodeId),
    [bundle?.nodes, bundle?.project.active_leaf_id, selectedNodeId]
  );
  const tracedIds = useMemo(() => {
    const path = tracePathToNode(bundle?.nodes ?? [], bundle?.project.active_leaf_id ?? selectedNodeId);
    return new Set(path.map((n) => n.id));
  }, [bundle?.nodes, bundle?.project.active_leaf_id, selectedNodeId]);

  const handleSaveNode = async () => {
    if (!bundle || !selectedNode) return;
    setSaveLabel("Saving...");
    try {
      const updated = await api.updateNode(
        bundle.project.id,
        selectedNode.id,
        nodeTitle,
        nodeBeat,
        nodeBody,
        nodeStatus,
        nodeLevel
      );
      setBundle(updated);
      setSaveLabel("Auto-saved");
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const handleAddNodeAt = async (parentId: string | null, level: ArcNode["level"]) => {
    if (!bundle) return;
    const title =
      level === "arc"
        ? "New Narrative Arc"
        : level === "chapter"
        ? "New Chapter / Section"
        : "New Paragraph Chunk";
    const [, newId] = await api.createNode(bundle.project.id, parentId, level, title, "", "");
    const traced = await api.setActiveLeaf(bundle.project.id, newId);
    setBundle(traced);
    setSelectedNodeId(newId);
  };

  const handleMoveNode = async (nodeId: string, direction: "up" | "down") => {
    if (!bundle) return;
    const updated = await api.moveNode(bundle.project.id, nodeId, direction);
    setBundle(updated);
  };

  const handleSaveContext = async (nextCtx: NarrativeContext, nextTitle = projectTitle) => {
    if (!bundle) return;
    setSaveLabel("Saving...");
    try {
      const updated = await api.updateContext(bundle.project.id, nextTitle, nextCtx);
      setBundle(updated);
      setSaveLabel("Auto-saved");
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const handleAddChild = async (parent: ArcNode) => {
    if (!bundle) return;
    const childLevel = parent.level === "arc" ? "chapter" : "chunk";
    const title = childLevel === "chapter" ? "New Chapter / Section" : "New Paragraph Chunk";
    const [, newId] = await api.createNode(
      bundle.project.id,
      parent.id,
      childLevel,
      title,
      "",
      ""
    );
    const traced = await api.setActiveLeaf(bundle.project.id, newId);
    setBundle(traced);
    setSelectedNodeId(newId);
  };

  const handleFork = async (nodeId: string) => {
    if (!bundle) return;
    const [, newId] = await api.forkNode(bundle.project.id, nodeId);
    const traced = await api.setActiveLeaf(bundle.project.id, newId);
    setBundle(traced);
    setSelectedNodeId(newId);
  };

  const handlePrune = async (node: ArcNode) => {
    if (!bundle) return;
    const reason = window.prompt(`Why are you cutting "${node.title}" to the Boneyard?`, "Exploring stronger alternative") ?? "";
    const updated = await api.pruneToBoneyard(bundle.project.id, node.id, reason);
    setBundle(updated);
    if (selectedNodeId === node.id) {
      setSelectedNodeId(updated.nodes[0]?.id ?? null);
    }
  };

  const handleTraceArc = async (nodeId: string) => {
    if (!bundle) return;
    const updated = await api.setActiveLeaf(bundle.project.id, nodeId);
    setBundle(updated);
    setSelectedNodeId(nodeId);
  };

  const handlePromoteBest = async (leafId: string) => {
    if (!bundle) return;
    const updated = await api.promoteBestBranch(bundle.project.id, leafId);
    setBundle(updated);
    setSelectedNodeId(leafId);
  };

  const handleRunChallenge = async (mode: "critique" | "compare" | "score" | "logic") => {
    if (!bundle) return;
    const targetId = selectedNode?.id ?? bundle.nodes[0]?.id;
    if (!targetId) return;
    setErrorMsg(null);
    setBusyMsg(
      mode === "compare"
        ? "Comparing competing branches..."
        : mode === "score"
        ? "Scoring arc against criteria..."
        : mode === "logic"
        ? "Auditing logical flow, contradictions & plot holes..."
        : "Critiquing arc & crafting comfort-zone push..."
    );
    try {
      // Flush any unsaved node edits first
      if (selectedNode) {
        await api.updateNode(bundle.project.id, selectedNode.id, nodeTitle, nodeBeat, nodeBody, nodeStatus);
      }
      const updated = await api.runChallenge(bundle.project.id, targetId, mode);
      setBundle(updated);
      setRightTab("critic");
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setBusyMsg(null);
    }
  };

  const handleDisposition = async (challengeId: string, disposition: "accepted" | "rejected" | "deferred") => {
    if (!bundle) return;
    const rationale = rationales[challengeId] ?? "";
    const updated = await api.dispositionChallenge(bundle.project.id, challengeId, disposition, rationale);
    setBundle(updated);
  };

  const handleRunCraft = async (craftMode: "thesaurus" | "grammar" | "alt_sentences" | "complexity") => {
    if (!bundle || !selectedNode) return;
    setErrorMsg(null);
    setCraftBusy(true);
    try {
      await api.updateNode(bundle.project.id, selectedNode.id, nodeTitle, nodeBeat, nodeBody, nodeStatus);
      const res = await api.runCraftAssist(
        bundle.project.id,
        selectedNode.id,
        craftMode,
        craftFocusText.trim() || nodeBody.slice(0, 240)
      );
      setCraftResult(res);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setCraftBusy(false);
    }
  };

  const localCraft = useMemo(() => analyzeLocalCraft(nodeBody), [nodeBody]);

  const centerColSpan =
    showLeftPanel && showRightPanel
      ? "col-span-4"
      : showLeftPanel && !showRightPanel
      ? "col-span-7"
      : !showLeftPanel && showRightPanel
      ? "col-span-8"
      : "col-span-12";

  const handleBackup = async () => {
    try {
      const path = await api.createBackup();
      setSaveLabel(`Backed up (${path.split(/[\\/]/).pop()})`);
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const markdownPreview = useMemo(
    () => (bundle ? formatArcAsMarkdown(bundle.project.title, activeArcNodes) : ""),
    [bundle, activeArcNodes]
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-stone-100 text-stone-900">
      {/* HEADER BAR */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-stone-900 text-amber-400">
              <GitBranch className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-stone-900">Responsible.ai — Threads</h1>
              <p className="text-[11px] text-stone-500">Narrative Engine · {saveLabel}</p>
            </div>
          </div>

          <select
            value={bundle?.project.id ?? ""}
            onChange={(e) => refreshProjectsAndLoad(e.target.value)}
            className="ml-2 max-w-52 rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-800 outline-none focus:border-amber-600"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.node_count} nodes)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNewProject(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-stone-800"
          >
            <FolderPlus className="h-3.5 w-3.5" /> New
          </button>
          <select
            value=""
            onChange={async (e) => {
              const id = e.target.value;
              if (!id) return;
              const sample = await api.loadSampleProject(id);
              await refreshProjectsAndLoad(sample.project.id);
            }}
            title="Load a robust sample multiverse showcasing different narrative forms"
            className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 outline-none hover:bg-amber-100 cursor-pointer"
          >
            <option value="">Load Sample...</option>
            <option value="salt_ledger">Story: The Salt Ledger</option>
            <option value="climate_speech">Speech: Climate High-Water Mark</option>
            <option value="policy_doc">Policy: AI Triage Governance</option>
            <option value="elevator_pitch">Pitch: GridPulse Seed Round</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5">
            <button
              type="button"
              onClick={() => setShowLeftPanel((v) => !v)}
              title={showLeftPanel ? "Hide Left Panel (Tree & Context)" : "Show Left Panel (Tree & Context)"}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-stone-700 hover:bg-white"
            >
              {showLeftPanel ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setShowRightPanel((v) => !v)}
              title={showRightPanel ? "Hide Right Panel (AI & Craft)" : "Show Right Panel (AI & Craft)"}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-stone-700 hover:bg-white"
            >
              {showRightPanel ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5">
            <button
              type="button"
              onClick={() => setViewTab("tree")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                viewTab === "tree" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Network className="h-3.5 w-3.5" /> Tree Map
            </button>
            <button
              type="button"
              onClick={() => setViewTab("outline")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                viewTab === "outline" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> Layer Outline
            </button>
            <button
              type="button"
              onClick={() => setViewTab("audit")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                viewTab === "audit" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <History className="h-3.5 w-3.5" /> Audit
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowBoneyard(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:border-amber-500"
          >
            <Archive className="h-3.5 w-3.5" /> Boneyard ({bundle?.boneyard.length ?? 0})
          </button>

          <button
            type="button"
            onClick={handleBackup}
            title="Create integrity-checked SQLite backup"
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-amber-500"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Backup
          </button>

          <button
            type="button"
            onClick={() => setShowAiSettings(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-amber-500"
          >
            <Settings className="h-3.5 w-3.5" />
            {aiSettings.provider === "lm_studio"
              ? "LM Studio"
              : aiSettings.provider === "gemini"
              ? "Gemini"
              : "Offline"}
          </button>

          <button
            type="button"
            onClick={() => setShowHowTo(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100"
            title="How-To Guide"
          >
            <HelpCircle className="h-3.5 w-3.5" /> How-To
          </button>

          <button
            type="button"
            onClick={() => setShowAbout(true)}
            className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100"
            title="About Threads"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* MAIN WORKBENCH */}
      <main className="grid flex-1 min-h-0 grid-cols-12 gap-3 p-3">
        {/* LEFT COLUMN: CONTEXT + TREE/OUTLINE/AUDIT (5 cols) */}
        {showLeftPanel && (
        <section className="col-span-5 flex flex-col min-h-0 rounded-2xl border border-stone-200 bg-white overflow-hidden">
          {/* Collapsible Context Header */}
          <div className="border-b border-stone-200 bg-stone-50/70 px-4 py-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-stone-700">Narrative Context</h2>
                <TooltipHint tip="Audience, tone, stakes, and non-negotiables are wrapped in <UNTRUSTED_CONTEXT_DATA> and sent to the AI Critic on every challenge." />
              </div>
              <button
                type="button"
                onClick={() => setContextOpen((v) => !v)}
                className="text-xs font-medium text-amber-700 hover:underline"
              >
                {contextOpen ? "Collapse" : "Expand"}
              </button>
            </div>
            {contextOpen && bundle && (
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  onBlur={() => handleSaveContext(ctxDraft, projectTitle)}
                  placeholder="Project title"
                  className="col-span-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  value={ctxDraft.audience}
                  onChange={(e) => setCtxDraft({ ...ctxDraft, audience: e.target.value })}
                  onBlur={() => handleSaveContext(ctxDraft)}
                  placeholder="Audience / Reader..."
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  value={ctxDraft.tone_voice}
                  onChange={(e) => setCtxDraft({ ...ctxDraft, tone_voice: e.target.value })}
                  onBlur={() => handleSaveContext(ctxDraft)}
                  placeholder="Tone & Voice..."
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  value={ctxDraft.stakes}
                  onChange={(e) => setCtxDraft({ ...ctxDraft, stakes: e.target.value })}
                  onBlur={() => handleSaveContext(ctxDraft)}
                  placeholder="Stakes / What is at risk..."
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  value={ctxDraft.non_negotiables}
                  onChange={(e) => setCtxDraft({ ...ctxDraft, non_negotiables: e.target.value })}
                  onBlur={() => handleSaveContext(ctxDraft)}
                  placeholder="Non-negotiables / Constraints..."
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs outline-none focus:border-amber-500"
                />
              </div>
            )}
          </div>

          {/* Multiverse Candidate Paths & Freeform Structure Bar */}
          {bundle && (
            <div className="border-b border-stone-200 bg-stone-50 px-3 py-2 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 shrink-0 mr-1">
                  Multiverse ({candidatePaths.length}):
                </span>
                {candidatePaths.map((cp, idx) => {
                  const isActive = (bundle.project.active_leaf_id ?? selectedNodeId) === cp.leafId;
                  return (
                    <button
                      key={cp.leafId}
                      type="button"
                      onClick={() => handleTraceArc(cp.leafId)}
                      title={cp.label}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                        cp.allSelected
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                          : isActive
                          ? "border-amber-600 bg-amber-50 text-amber-900"
                          : "border-stone-200 bg-white text-stone-600 hover:border-stone-400"
                      }`}
                    >
                      {cp.allSelected && <Award className="h-3 w-3 text-emerald-600" />}
                      <span>Branch {idx + 1}</span>
                      <span className="text-[10px] text-stone-400">({cp.nodes.length})</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAddNodeAt(bundle.nodes.find((n) => !n.parent_id)?.id ?? null, "chapter")}
                  title="Add a new Chapter / Section to the root arc"
                  className="rounded-md border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700 hover:border-amber-500 flex items-center gap-0.5"
                >
                  <Plus className="h-3 w-3" /> Chapter
                </button>
                <button
                  type="button"
                  onClick={() => handleAddNodeAt(null, "arc")}
                  title="Add a new top-level Narrative Arc"
                  className="rounded-md border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700 hover:border-amber-500 flex items-center gap-0.5"
                >
                  <Plus className="h-3 w-3" /> Arc
                </button>
              </div>
            </div>
          )}

          {/* Tree / Outline / Audit Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3">
            {viewTab === "tree" && (
              <TreeMapView
                tree={tree}
                selectedNodeId={selectedNodeId}
                tracedIds={tracedIds}
                onSelect={setSelectedNodeId}
                onAddChild={handleAddChild}
                onFork={handleFork}
                onPrune={handlePrune}
                onTraceArc={handleTraceArc}
                onPromoteBest={handlePromoteBest}
              />
            )}

            {viewTab === "outline" && (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-stone-500 mb-1">
                  Showing traced complete arc ({activeArcNodes.length} nodes):
                </p>
                {activeArcNodes.map((n, idx) => (
                  <div
                    key={n.id}
                    onClick={() => setSelectedNodeId(n.id)}
                    className={`rounded-xl border p-3 cursor-pointer ${
                      n.id === selectedNodeId
                        ? "border-amber-600 bg-amber-50/70"
                        : "border-stone-200 bg-stone-50/50 hover:border-stone-300"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-stone-900">
                      <span>
                        {idx + 1}. [{n.level.toUpperCase()}] {n.title}
                      </span>
                      <span className="text-[11px] font-normal text-stone-500">{n.status}</span>
                    </div>
                    {n.beat_summary && <p className="mt-1 text-xs text-stone-600">{n.beat_summary}</p>}
                  </div>
                ))}
              </div>
            )}

            {viewTab === "audit" && (
              <div className="flex flex-col gap-2">
                {(bundle?.audit_log ?? []).map((entry) => (
                  <div key={entry.id} className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 text-xs">
                    <div className="flex items-center justify-between font-semibold text-stone-800">
                      <span>{entry.event_type}</span>
                      <span className="text-[10px] font-normal text-stone-400">
                        {new Date(entry.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-stone-500 truncate">
                      hash: {entry.entry_hash.slice(0, 16)}… ← {entry.prev_hash.slice(0, 12)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
        )}

        {/* CENTER COLUMN: NODE INSPECTOR & PROSE CHUNK EDITOR */}
        <section className={`${centerColSpan} flex flex-col min-h-0 rounded-2xl border border-stone-200 bg-white overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/70 px-4 py-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone-700">
              {selectedNode ? `${selectedNode.level} Editor` : "Node Editor"}
            </h2>
            {selectedNode && (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleAddNodeAt(selectedNode.id, "chapter")}
                  title="Add a new Chapter / Section under this node"
                  className="rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:border-amber-500 flex items-center gap-1"
                >
                  <Plus className="h-3 w-3" /> Chapter
                </button>
                <button
                  type="button"
                  onClick={() => handleAddNodeAt(selectedNode.id, "chunk")}
                  title="Add a new Paragraph Chunk under this node"
                  className="rounded-md border border-stone-300 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:border-amber-500 flex items-center gap-1"
                >
                  <Plus className="h-3 w-3" /> Chunk
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveNode(selectedNode.id, "up")}
                  title="Move earlier among siblings"
                  className="rounded-md border border-stone-300 bg-white px-1.5 py-1 text-[11px] font-semibold text-stone-600 hover:border-amber-500"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveNode(selectedNode.id, "down")}
                  title="Move later among siblings"
                  className="rounded-md border border-stone-300 bg-white px-1.5 py-1 text-[11px] font-semibold text-stone-600 hover:border-amber-500"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => handleFork(selectedNode.id)}
                  title="Fork alternative branch"
                  className="rounded-md border border-stone-300 bg-white p-1 text-stone-600 hover:border-amber-500"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                </button>
                {selectedNode.parent_id && (
                  <button
                    type="button"
                    onClick={() => handlePrune(selectedNode)}
                    title="Send to Boneyard"
                    className="rounded-md border border-stone-300 bg-white p-1 text-stone-500 hover:border-rose-400 hover:text-rose-600"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {selectedNode ? (
            <div className="flex flex-1 flex-col min-h-0 gap-3 p-4 overflow-y-auto">
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-stone-500 mb-1">Title</label>
                  <input
                    type="text"
                    value={nodeTitle}
                    onChange={(e) => setNodeTitle(e.target.value)}
                    onBlur={handleSaveNode}
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm font-semibold outline-none focus:border-amber-600"
                  />
                </div>
                <div className="w-24">
                  <label className="block text-[11px] font-semibold text-stone-500 mb-1">Level</label>
                  <select
                    value={nodeLevel}
                    onChange={(e) => {
                      const next = e.target.value as ArcNode["level"];
                      setNodeLevel(next);
                      if (bundle && selectedNode) {
                        api
                          .updateNode(bundle.project.id, selectedNode.id, nodeTitle, nodeBeat, nodeBody, nodeStatus, next)
                          .then(setBundle);
                      }
                    }}
                    className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-amber-600"
                  >
                    <option value="arc">Arc</option>
                    <option value="chapter">Chapter</option>
                    <option value="chunk">Chunk</option>
                  </select>
                </div>
                <div className="w-26">
                  <label className="block text-[11px] font-semibold text-stone-500 mb-1">Status</label>
                  <select
                    value={nodeStatus}
                    onChange={(e) => {
                      const next = e.target.value as ArcNode["status"];
                      setNodeStatus(next);
                      if (bundle && selectedNode) {
                        api
                          .updateNode(bundle.project.id, selectedNode.id, nodeTitle, nodeBeat, nodeBody, next, nodeLevel)
                          .then(setBundle);
                      }
                    }}
                    className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-amber-600"
                  >
                    <option value="draft">Draft</option>
                    <option value="selected">Selected</option>
                    <option value="needs_work">Needs Work</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="text-[11px] font-semibold text-stone-500">Beat / Structural Intent</label>
                  <TooltipHint tip="Summarize what this chapter or paragraph chunk accomplishes in the narrative arc." />
                </div>
                <textarea
                  rows={2}
                  value={nodeBeat}
                  onChange={(e) => setNodeBeat(e.target.value)}
                  onBlur={handleSaveNode}
                  placeholder="What shifts in this beat?"
                  className="w-full resize-none rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs outline-none focus:border-amber-600"
                />
              </div>

              <div className="flex flex-1 flex-col min-h-0">
                <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                  Paragraph / Prose Draft (Human-Authored Only)
                </label>
                <textarea
                  value={nodeBody}
                  onChange={(e) => setNodeBody(e.target.value)}
                  onBlur={handleSaveNode}
                  onSelect={(e) => {
                    const el = e.currentTarget;
                    const sel = el.value.slice(el.selectionStart, el.selectionEnd).trim();
                    if (sel) setCraftFocusText(sel);
                  }}
                  placeholder="Write your paragraph-level prose here. Highlight any word or sentence to send it to Craft Tools (Thesaurus / Alt. Sentences)..."
                  className="flex-1 min-h-36 w-full resize-none rounded-xl border border-stone-300 p-3 text-sm leading-relaxed outline-none focus:border-amber-600"
                />
              </div>
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-stone-500">Select a node in the tree to edit it.</div>
          )}
        </section>

        {/* RIGHT COLUMN: AI CHALLENGER, CRAFT, RUBRIC & COMPLETE ARC EXPORT */}
        {showRightPanel && (
        <section className="col-span-3 flex flex-col min-h-0 rounded-2xl border border-stone-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50/70 px-3 py-2">
            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 flex-wrap">
              <button
                type="button"
                onClick={() => setRightTab("critic")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${
                  rightTab === "critic" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-600" /> Critic
              </button>
              <button
                type="button"
                onClick={() => setRightTab("craft")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${
                  rightTab === "craft" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-700" /> Craft
              </button>
              <button
                type="button"
                onClick={() => setRightTab("rubric")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${
                  rightTab === "rubric" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600"
                }`}
              >
                <Scale className="h-3.5 w-3.5" /> Rubric ({bundle?.criteria.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setRightTab("export")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold ${
                  rightTab === "export" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600"
                }`}
              >
                <FileText className="h-3.5 w-3.5" /> Output
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="mx-3 mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {errorMsg}
            </div>
          )}

          {rightTab === "critic" && (
            <div className="flex flex-1 flex-col min-h-0">
              <div className="flex flex-wrap items-center gap-1.5 border-b border-stone-100 p-3">
                <button
                  type="button"
                  disabled={!!busyMsg}
                  onClick={() => handleRunChallenge("critique")}
                  className="rounded-lg bg-stone-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  Critique Arc
                </button>
                <button
                  type="button"
                  disabled={!!busyMsg}
                  onClick={() => handleRunChallenge("compare")}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 hover:border-amber-500 disabled:opacity-50"
                >
                  Compare Branches
                </button>
                <button
                  type="button"
                  disabled={!!busyMsg}
                  onClick={() => handleRunChallenge("score")}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 hover:border-amber-500 disabled:opacity-50"
                >
                  Score Criteria
                </button>
                <button
                  type="button"
                  disabled={!!busyMsg}
                  onClick={() => handleRunChallenge("logic")}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 hover:border-amber-500 disabled:opacity-50"
                >
                  Logic &amp; Plot Holes
                </button>
                {busyMsg && <span className="text-xs text-amber-700 font-medium">{busyMsg}</span>}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-3">
                {(bundle?.challenges ?? []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-stone-200 p-6 text-center text-xs text-stone-500">
                    Run a challenge above. The AI Critic will evaluate your arc without writing prose for you—and will always push you slightly outside your comfort zone.
                  </div>
                ) : (
                  (bundle?.challenges ?? []).map((ch) => (
                    <div
                      key={ch.id}
                      className={`rounded-xl border p-3.5 flex flex-col gap-2.5 ${
                        ch.is_stale ? "border-amber-300 bg-amber-50/40" : "border-stone-200 bg-stone-50/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-stone-900 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            {ch.mode}
                          </span>
                          {ch.is_stale && (
                            <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              Stale (Arc Edited)
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold capitalize text-stone-500">
                          {ch.disposition}
                        </span>
                      </div>

                      <p className="text-xs text-stone-800 leading-relaxed">
                        {humanizeNodeRefs(ch.response.summary, bundle?.nodes ?? [])}
                      </p>

                      {ch.response.weaknesses.length > 0 && (
                        <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-2 text-xs text-rose-900">
                          <div className="font-bold mb-0.5">Gaps / Contradictions</div>
                          <ul className="list-disc pl-4 space-y-0.5">
                            {ch.response.weaknesses.map((w, i) => (
                              <li key={i}>{humanizeNodeRefs(w, bundle?.nodes ?? [])}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {ch.response.recommended_branch_id && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs text-emerald-900">
                          <span>
                            <strong>Recommended Branch:</strong>{" "}
                            {bundle?.nodes.find((n) => n.id === ch.response.recommended_branch_id)?.title ??
                              ch.response.recommended_branch_id}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              ch.response.recommended_branch_id &&
                              handlePromoteBest(ch.response.recommended_branch_id)
                            }
                            className="shrink-0 rounded-md bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 flex items-center gap-1"
                          >
                            <Award className="h-3 w-3" /> Promote Best
                          </button>
                        </div>
                      )}

                      {ch.response.comfort_zone_push && (
                        <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950">
                          <div className="flex items-center gap-1 font-bold text-amber-900 mb-0.5">
                            <Flame className="h-3.5 w-3.5 text-amber-600" /> Comfort-Zone Push
                          </div>
                          {humanizeNodeRefs(ch.response.comfort_zone_push, bundle?.nodes ?? [])}
                        </div>
                      )}

                      {ch.response.scores.length > 0 && (
                        <div className="flex flex-col gap-1">
                          {ch.response.scores.map((s, idx) => (
                            <div key={idx} className="rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs">
                              <div className="flex justify-between font-semibold text-stone-800">
                                <span>{s.criterion}</span>
                                <span className="text-amber-700">{s.score}/10</span>
                              </div>
                              <p className="text-[11px] text-stone-500">
                                {humanizeNodeRefs(s.rationale, bundle?.nodes ?? [])}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {ch.response.structural_questions.length > 0 && (
                        <ul className="list-disc pl-4 text-xs text-stone-600 space-y-0.5">
                          {ch.response.structural_questions.map((q, i) => (
                            <li key={i}>{humanizeNodeRefs(q, bundle?.nodes ?? [])}</li>
                          ))}
                        </ul>
                      )}

                      <div className="flex flex-col gap-1.5 pt-1 border-t border-stone-200">
                        <input
                          type="text"
                          value={rationales[ch.id] ?? ch.rationale}
                          onChange={(e) => setRationales({ ...rationales, [ch.id]: e.target.value })}
                          placeholder="Human disposition rationale..."
                          className="w-full rounded-md border border-stone-200 bg-white px-2 py-1 text-xs outline-none focus:border-amber-500"
                        />
                        <div className="flex gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowMarkdownModal(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800 hover:border-amber-500"
                  >
                    <Eye className="h-3.5 w-3.5" /> Markdown View
                  </button>
                          {(["accepted", "rejected", "deferred"] as const).map((disp) => (
                            <button
                              key={disp}
                              type="button"
                              onClick={() => handleDisposition(ch.id, disp)}
                              className={`flex-1 rounded-md border px-2 py-1 text-[11px] font-semibold capitalize ${
                                ch.disposition === disp
                                  ? "border-stone-900 bg-stone-900 text-white"
                                  : "border-stone-300 bg-white text-stone-700 hover:border-amber-500"
                              }`}
                            >
                              {disp}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {rightTab === "craft" && (
            <div className="flex flex-1 flex-col min-h-0 overflow-y-auto p-3 gap-3">
              {/* Instant Offline Sentence Complexity & Pacing */}
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-800">Local Sentence Complexity</span>
                  <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-800">
                    {localCraft.complexityLabel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-stone-200 bg-white p-1.5">
                    <div className="text-sm font-bold text-stone-900">{localCraft.wordCount}</div>
                    <div className="text-[10px] text-stone-500">Words</div>
                  </div>
                  <div className="rounded-lg border border-stone-200 bg-white p-1.5">
                    <div className="text-sm font-bold text-stone-900">{localCraft.avgWordsPerSentence}</div>
                    <div className="text-[10px] text-stone-500">Avg W/Sent</div>
                  </div>
                  <div className="rounded-lg border border-stone-200 bg-white p-1.5">
                    <div className="text-sm font-bold text-stone-900">{localCraft.longestSentenceWords}</div>
                    <div className="text-[10px] text-stone-500">Longest Sent</div>
                  </div>
                </div>
                {localCraft.fillerWords.length > 0 && (
                  <p className="text-[11px] text-amber-800">
                    <strong>Filler words:</strong> {localCraft.fillerWords.join(", ")}
                  </p>
                )}
                {localCraft.repeatedWords.length > 0 && (
                  <p className="text-[11px] text-stone-600">
                    <strong>Repeated:</strong> {localCraft.repeatedWords.join(", ")}
                  </p>
                )}
              </div>

              {/* AI Craft Assistant (Non-Overwriting Suggestions) */}
              <div className="rounded-xl border border-stone-200 bg-white p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-stone-800">Target Word or Sentence</label>
                  <TooltipHint tip="Highlight text in the editor or type a word/sentence here. Suggestions never auto-overwrite your draft." />
                </div>
                <input
                  type="text"
                  value={craftFocusText}
                  onChange={(e) => setCraftFocusText(e.target.value)}
                  placeholder="Highlight in editor or enter a word/sentence..."
                  className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs outline-none focus:border-amber-600"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={craftBusy}
                    onClick={() => handleRunCraft("thesaurus")}
                    className="rounded-lg bg-stone-900 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                  >
                    Thesaurus / Words
                  </button>
                  <button
                    type="button"
                    disabled={craftBusy}
                    onClick={() => handleRunCraft("alt_sentences")}
                    className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-stone-800 hover:border-amber-500 disabled:opacity-50"
                  >
                    Alt. Sentences
                  </button>
                  <button
                    type="button"
                    disabled={craftBusy}
                    onClick={() => handleRunCraft("grammar")}
                    className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-stone-800 hover:border-amber-500 disabled:opacity-50"
                  >
                    Grammar Check
                  </button>
                  <button
                    type="button"
                    disabled={craftBusy}
                    onClick={() => handleRunCraft("complexity")}
                    className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-stone-800 hover:border-amber-500 disabled:opacity-50"
                  >
                    Complexity Audit
                  </button>
                </div>
                {craftBusy && <span className="text-xs text-amber-700 font-medium">Analyzing craft...</span>}
              </div>

              {craftResult && (
                <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 flex flex-col gap-2">
                  <div className="text-xs font-bold uppercase text-stone-700">{craftResult.mode}</div>
                  <p className="text-xs text-stone-700">{craftResult.summary}</p>
                  {craftResult.items.map((item, idx) => (
                    <div key={idx} className="rounded-lg border border-stone-200 bg-white p-2 flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-stone-900">{item.label}</span>
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(item.label)}
                          title="Copy suggestion (never auto-overwrites)"
                          className="shrink-0 rounded border border-stone-200 p-1 text-stone-500 hover:border-amber-500 hover:text-amber-800"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                      <p className="text-[11px] text-stone-600">{item.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {rightTab === "rubric" && bundle && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                {bundle.criteria.map((c) => (
                  <div key={c.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 flex justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-stone-900">
                        {c.name} <span className="text-stone-400 font-normal">(w: {c.weight})</span>
                      </div>
                      <p className="text-xs text-stone-600">{c.description}</p>
                    </div>
                    {!c.is_default && (
                      <button
                        type="button"
                        onClick={() => api.deleteCriterion(bundle.project.id, c.id).then(setBundle)}
                        className="text-xs text-rose-600 hover:underline self-start"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newCritName.trim()) return;
                  const updated = await api.addCriterion(bundle.project.id, newCritName, newCritDesc, 1.0);
                  setBundle(updated);
                  setNewCritName("");
                  setNewCritDesc("");
                }}
                className="rounded-xl border border-stone-200 bg-white p-3 flex flex-col gap-2"
              >
                <div className="text-xs font-bold text-stone-800">Add Custom Criterion</div>
                <input
                  type="text"
                  value={newCritName}
                  onChange={(e) => setNewCritName(e.target.value)}
                  placeholder="Criterion name (e.g., Subtext)"
                  className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs"
                />
                <input
                  type="text"
                  value={newCritDesc}
                  onChange={(e) => setNewCritDesc(e.target.value)}
                  placeholder="What should the AI evaluate?"
                  className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs"
                />
                <button
                  type="submit"
                  className="self-end rounded-lg bg-stone-900 px-3 py-1 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  Add Criterion
                </button>
              </form>
            </div>
          )}

          {rightTab === "export" && bundle && (
            <div className="flex flex-1 flex-col min-h-0 p-3 gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Selected Arc ({activeArcNodes.length} nodes)
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowMarkdownModal(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800 hover:border-amber-500"
                  >
                    <Eye className="h-3.5 w-3.5" /> Markdown View
                  </button>
                  {(bundle.project.active_leaf_id ?? selectedNodeId) && (
                    <button
                      type="button"
                      onClick={() =>
                        handlePromoteBest((bundle.project.active_leaf_id ?? selectedNodeId)!)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <Award className="h-3.5 w-3.5" /> Promote Best
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => downloadTextFile(`${bundle.project.title}.md`, markdownPreview, "text/markdown")}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:border-amber-500"
                  >
                    <Download className="h-3.5 w-3.5" /> .md
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${bundle.project.title}.txt`,
                        formatArcAsPlainText(bundle.project.title, activeArcNodes)
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:border-amber-500"
                  >
                    <Download className="h-3.5 w-3.5" /> .txt
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${bundle.project.title}.json`,
                        JSON.stringify(bundle, null, 2),
                        "application/json"
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:border-amber-500"
                  >
                    <Download className="h-3.5 w-3.5" /> .json
                  </button>
                </div>
              </div>
              <pre className="flex-1 min-h-0 overflow-y-auto whitespace-pre-wrap rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs leading-relaxed text-stone-800 font-sans">
                {markdownPreview}
              </pre>
            </div>
          )}
        </section>
        )}
      </main>

      {showNewProject && (
        <NewProjectModal
          templates={templates}
          onCreate={async (title, tplId) => {
            const created = await api.createProject(title, tplId);
            setShowNewProject(false);
            await refreshProjectsAndLoad(created.project.id);
          }}
          onClose={() => setShowNewProject(false)}
        />
      )}

      {showBoneyard && bundle && (
        <BoneyardModal
          entries={bundle.boneyard}
          selectedNodeTitle={selectedNode?.title ?? null}
          onRestoreOriginal={(id) =>
            api.restoreFromBoneyard(bundle.project.id, id, null).then(setBundle)
          }
          onGraftToSelected={(id) =>
            api.restoreFromBoneyard(bundle.project.id, id, selectedNode?.id ?? null).then(setBundle)
          }
          onPurge={(id) => api.purgeBoneyardItem(bundle.project.id, id).then(setBundle)}
          onClose={() => setShowBoneyard(false)}
        />
      )}

      {showAiSettings && (
        <AiSettingsModal
          settings={aiSettings}
          onSave={setAiSettings}
          onClose={() => setShowAiSettings(false)}
        />
      )}

      {showHowTo && <HowToModal onClose={() => setShowHowTo(false)} />}

      {showMarkdownModal && bundle && (
        <MarkdownPreviewModal
          title={bundle.project.title}
          markdown={markdownPreview}
          onDownloadMd={() =>
            downloadTextFile(`${bundle.project.title}.md`, markdownPreview, "text/markdown")
          }
          onClose={() => setShowMarkdownModal(false)}
        />
      )}

      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}
    </div>
  );
}

export default App;
