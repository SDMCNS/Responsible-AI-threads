use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NarrativeContext {
    pub form_type: String,
    pub audience: String,
    pub tone_voice: String,
    pub stakes: String,
    pub themes: String,
    pub non_negotiables: String,
    pub notes: String,
}

impl Default for NarrativeContext {
    fn default() -> Self {
        Self {
            form_type: "story".to_string(),
            audience: String::new(),
            tone_voice: String::new(),
            stakes: String::new(),
            themes: String::new(),
            non_negotiables: String::new(),
            notes: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectSummary {
    pub id: String,
    pub title: String,
    pub template_id: String,
    pub updated_at: String,
    pub node_count: usize,
    pub boneyard_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub title: String,
    pub template_id: String,
    pub context: NarrativeContext,
    pub active_leaf_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArcNode {
    pub id: String,
    pub project_id: String,
    pub parent_id: Option<String>,
    pub level: String, // "arc" | "chapter" | "chunk"
    pub sort_order: i64,
    pub title: String,
    pub beat_summary: String,
    pub body: String,
    pub status: String, // "draft" | "selected" | "needs_work"
    pub content_hash: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BoneyardEntry {
    pub id: String,
    pub project_id: String,
    pub original_parent_id: Option<String>,
    pub root_title: String,
    pub root_level: String,
    pub subtree_nodes: Vec<ArcNode>,
    pub cut_reason: String,
    pub cut_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScoringCriterion {
    pub id: String,
    pub project_id: String,
    pub name: String,
    pub description: String,
    pub weight: f64,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CriterionScore {
    pub criterion: String,
    pub score: u8,
    pub rationale: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChallengeResponse {
    pub summary: String,
    pub strengths: Vec<String>,
    pub weaknesses: Vec<String>,
    pub comfort_zone_push: String,
    pub structural_questions: Vec<String>,
    pub recommended_branch_id: Option<String>,
    pub scores: Vec<CriterionScore>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChallengeRecord {
    pub id: String,
    pub project_id: String,
    pub target_node_id: String,
    pub mode: String, // "critique" | "compare" | "score"
    pub input_hash: String,
    pub is_stale: bool,
    pub response: ChallengeResponse,
    pub disposition: String, // "pending" | "accepted" | "rejected" | "deferred"
    pub rationale: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEntry {
    pub id: String,
    pub project_id: String,
    pub event_type: String,
    pub payload_json: String,
    pub prev_hash: String,
    pub entry_hash: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectBundle {
    pub project: Project,
    pub nodes: Vec<ArcNode>,
    pub boneyard: Vec<BoneyardEntry>,
    pub criteria: Vec<ScoringCriterion>,
    pub challenges: Vec<ChallengeRecord>,
    pub audit_log: Vec<AuditEntry>,
    pub current_arc_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateLayerSeed {
    pub level: String,
    pub title: String,
    pub beat_summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateCriterionSeed {
    pub name: String,
    pub description: String,
    pub weight: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleTemplate {
    pub id: String,
    pub name: String,
    pub form_type: String,
    pub description: String,
    pub default_layers: Vec<TemplateLayerSeed>,
    pub default_criteria: Vec<TemplateCriterionSeed>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiSettings {
    pub provider: String, // "lm_studio" | "gemini" | "offline"
    pub lm_studio_url: String,
    pub lm_studio_model: String,
    pub gemini_model: String,
    pub has_gemini_key: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CraftItem {
    pub label: String,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CraftResponse {
    pub mode: String,
    pub summary: String,
    pub items: Vec<CraftItem>,
}
