export interface NarrativeContext {
  form_type: string;
  audience: string;
  tone_voice: string;
  stakes: string;
  themes: string;
  non_negotiables: string;
  notes: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  template_id: string;
  updated_at: string;
  node_count: number;
  boneyard_count: number;
}

export interface Project {
  id: string;
  title: string;
  template_id: string;
  context: NarrativeContext;
  active_leaf_id: string | null;
  created_at: string;
  updated_at: string;
}

export type NodeLevel = "arc" | "chapter" | "chunk";
export type NodeStatus = "draft" | "selected" | "needs_work";

export interface ArcNode {
  id: string;
  project_id: string;
  parent_id: string | null;
  level: NodeLevel;
  sort_order: number;
  title: string;
  beat_summary: string;
  body: string;
  status: NodeStatus;
  content_hash: string;
  updated_at: string;
}

export interface BoneyardEntry {
  id: string;
  project_id: string;
  original_parent_id: string | null;
  root_title: string;
  root_level: string;
  subtree_nodes: ArcNode[];
  cut_reason: string;
  cut_at: string;
}

export interface ScoringCriterion {
  id: string;
  project_id: string;
  name: string;
  description: string;
  weight: number;
  is_default: boolean;
}

export interface CriterionScore {
  criterion: string;
  score: number;
  rationale: string;
}

export interface ChallengeResponse {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  comfort_zone_push: string;
  structural_questions: string[];
  recommended_branch_id: string | null;
  scores: CriterionScore[];
}

export interface ChallengeRecord {
  id: string;
  project_id: string;
  target_node_id: string;
  mode: "critique" | "compare" | "score" | "logic";
  input_hash: string;
  is_stale: boolean;
  response: ChallengeResponse;
  disposition: "pending" | "accepted" | "rejected" | "deferred";
  rationale: string;
  created_at: string;
}

export interface AuditEntry {
  id: string;
  project_id: string;
  event_type: string;
  payload_json: string;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

export interface ProjectBundle {
  project: Project;
  nodes: ArcNode[];
  boneyard: BoneyardEntry[];
  criteria: ScoringCriterion[];
  challenges: ChallengeRecord[];
  audit_log: AuditEntry[];
  current_arc_hash: string;
}

export interface ModuleTemplate {
  id: string;
  name: string;
  form_type: string;
  description: string;
  default_layers: { level: string; title: string; beat_summary: string }[];
  default_criteria: { name: string; description: string; weight: number }[];
}

export interface AiSettings {
  provider: "lm_studio" | "gemini" | "offline";
  lm_studio_url: string;
  lm_studio_model: string;
  gemini_model: string;
  has_gemini_key: boolean;
}

export interface CraftItem {
  label: string;
  detail: string;
}

export interface CraftResponse {
  mode: string;
  summary: string;
  items: CraftItem[];
}
