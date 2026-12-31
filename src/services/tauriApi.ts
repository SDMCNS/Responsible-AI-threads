import { invoke } from "@tauri-apps/api/core";
import type {
  AiSettings,
  CraftResponse,
  ModuleTemplate,
  NarrativeContext,
  ProjectBundle,
  ProjectSummary,
} from "../types";

export const api = {
  getTemplates: () => invoke<ModuleTemplate[]>("get_templates"),
  listProjects: () => invoke<ProjectSummary[]>("list_projects"),
  createProject: (title: string, templateId: string) =>
    invoke<ProjectBundle>("create_project", { title, templateId }),
  loadSampleProject: (sampleId: string) =>
    invoke<ProjectBundle>("load_sample_project", { sampleId }),
  loadProject: (projectId: string) => invoke<ProjectBundle>("load_project", { projectId }),
  updateContext: (projectId: string, title: string, context: NarrativeContext) =>
    invoke<ProjectBundle>("update_context", { projectId, title, context }),
  setActiveLeaf: (projectId: string, leafId: string | null) =>
    invoke<ProjectBundle>("set_active_leaf", { projectId, leafId }),
  promoteBestBranch: (projectId: string, leafId: string) =>
    invoke<ProjectBundle>("promote_best_branch", { projectId, leafId }),
  createNode: (
    projectId: string,
    parentId: string | null,
    level: string,
    title: string,
    beatSummary: string,
    body: string
  ) =>
    invoke<[ProjectBundle, string]>("create_node", {
      projectId,
      parentId,
      level,
      title,
      beatSummary,
      body,
    }),
  updateNode: (
    projectId: string,
    nodeId: string,
    title: string,
    beatSummary: string,
    body: string,
    status: string,
    level?: string
  ) =>
    invoke<ProjectBundle>("update_node", {
      projectId,
      nodeId,
      title,
      beatSummary,
      body,
      status,
      level: level ?? null,
    }),
  moveNode: (projectId: string, nodeId: string, direction: "up" | "down") =>
    invoke<ProjectBundle>("move_node", { projectId, nodeId, direction }),
  forkNode: (projectId: string, sourceNodeId: string) =>
    invoke<[ProjectBundle, string]>("fork_node", { projectId, sourceNodeId }),
  pruneToBoneyard: (projectId: string, nodeId: string, cutReason: string) =>
    invoke<ProjectBundle>("prune_to_boneyard", { projectId, nodeId, cutReason }),
  restoreFromBoneyard: (projectId: string, boneyardId: string, targetParentId: string | null) =>
    invoke<ProjectBundle>("restore_from_boneyard", { projectId, boneyardId, targetParentId }),
  purgeBoneyardItem: (projectId: string, boneyardId: string) =>
    invoke<ProjectBundle>("purge_boneyard_item", { projectId, boneyardId }),
  addCriterion: (projectId: string, name: string, description: string, weight: number) =>
    invoke<ProjectBundle>("add_criterion", { projectId, name, description, weight }),
  deleteCriterion: (projectId: string, criterionId: string) =>
    invoke<ProjectBundle>("delete_criterion", { projectId, criterionId }),
  getAiSettings: () => invoke<AiSettings>("get_ai_settings"),
  saveAiSettings: (
    provider: string,
    lmStudioUrl: string,
    lmStudioModel: string,
    geminiModel: string,
    geminiApiKey?: string
  ) =>
    invoke<AiSettings>("save_ai_settings", {
      provider,
      lmStudioUrl,
      lmStudioModel,
      geminiModel,
      geminiApiKey: geminiApiKey ?? null,
    }),
  listLmStudioModels: (baseUrl: string) =>
    invoke<string[]>("list_lm_studio_models", { baseUrl }),
  runChallenge: (
    projectId: string,
    targetNodeId: string,
    mode: "critique" | "compare" | "score" | "logic"
  ) => invoke<ProjectBundle>("run_challenge", { projectId, targetNodeId, mode }),
  runCraftAssist: (
    projectId: string,
    targetNodeId: string,
    craftMode: "thesaurus" | "grammar" | "alt_sentences" | "complexity",
    focusText: string
  ) =>
    invoke<CraftResponse>("run_craft_assist", {
      projectId,
      targetNodeId,
      craftMode,
      focusText,
    }),
  dispositionChallenge: (
    projectId: string,
    challengeId: string,
    disposition: string,
    rationale: string
  ) =>
    invoke<ProjectBundle>("disposition_challenge", {
      projectId,
      challengeId,
      disposition,
      rationale,
    }),
  createBackup: () => invoke<string>("create_backup"),
};
