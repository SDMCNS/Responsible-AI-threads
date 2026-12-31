use std::collections::{HashMap, HashSet};
use std::path::Path;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::models::{
    ArcNode, AuditEntry, BoneyardEntry, ChallengeRecord, ChallengeResponse, NarrativeContext,
    Project, ProjectBundle, ProjectSummary, ScoringCriterion,
};
use crate::templates::builtin_templates;

pub fn now_iso() -> String {
    Utc::now().to_rfc3339()
}

pub fn sha256_hex(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    hex::encode(hasher.finalize())
}

pub fn compute_node_hash(title: &str, beat_summary: &str, body: &str, level: &str) -> String {
    sha256_hex(&format!("{level}|{title}|{beat_summary}|{body}"))
}

pub fn compute_project_arc_hash(context: &NarrativeContext, nodes: &[ArcNode]) -> String {
    let ctx_json = serde_json::to_string(context).unwrap_or_default();
    let mut sorted = nodes.to_vec();
    sorted.sort_by(|a, b| a.id.cmp(&b.id));
    let node_str: String = sorted
        .iter()
        .map(|n| format!("{}:{}:{}", n.id, n.parent_id.as_deref().unwrap_or(""), n.content_hash))
        .collect::<Vec<_>>()
        .join(";");
    sha256_hex(&format!("{ctx_json}||{node_str}"))
}

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("Failed to create db dir: {e}"))?;
        }
        let conn = Connection::open(path).map_err(|e| format!("Failed to open SQLite: {e}"))?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")
            .map_err(|e| format!("Failed to configure SQLite: {e}"))?;
        let db = Self { conn };
        db.init_schema()?;
        Ok(db)
    }

    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory().map_err(|e| format!("Failed to open memory db: {e}"))?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")
            .map_err(|e| format!("Failed to configure SQLite: {e}"))?;
        let db = Self { conn };
        db.init_schema()?;
        Ok(db)
    }

    fn init_schema(&self) -> Result<(), String> {
        self.conn
            .execute_batch(
                "
                CREATE TABLE IF NOT EXISTS projects (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    template_id TEXT NOT NULL,
                    context_json TEXT NOT NULL,
                    active_leaf_id TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS nodes (
                    id TEXT PRIMARY KEY,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    parent_id TEXT,
                    level TEXT NOT NULL,
                    sort_order INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    beat_summary TEXT NOT NULL,
                    body TEXT NOT NULL,
                    status TEXT NOT NULL,
                    content_hash TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS boneyard (
                    id TEXT PRIMARY KEY,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    original_parent_id TEXT,
                    root_title TEXT NOT NULL,
                    root_level TEXT NOT NULL,
                    subtree_json TEXT NOT NULL,
                    cut_reason TEXT NOT NULL,
                    cut_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS criteria (
                    id TEXT PRIMARY KEY,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL,
                    weight REAL NOT NULL,
                    is_default INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS challenges (
                    id TEXT PRIMARY KEY,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    target_node_id TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    input_hash TEXT NOT NULL,
                    response_json TEXT NOT NULL,
                    disposition TEXT NOT NULL,
                    rationale TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS audit_log (
                    id TEXT PRIMARY KEY,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    event_type TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    prev_hash TEXT NOT NULL,
                    entry_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                ",
            )
            .map_err(|e| format!("Schema init failed: {e}"))
    }

    fn append_audit(&self, project_id: &str, event_type: &str, payload: serde_json::Value) -> Result<(), String> {
        let prev_hash: String = self
            .conn
            .query_row(
                "SELECT entry_hash FROM audit_log WHERE project_id = ?1 ORDER BY rowid DESC LIMIT 1",
                params![project_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .unwrap_or_else(|| "GENESIS".to_string());

        let id = Uuid::new_v4().to_string();
        let created_at = now_iso();
        let payload_json = payload.to_string();
        let entry_hash = sha256_hex(&format!("{prev_hash}|{project_id}|{event_type}|{payload_json}|{created_at}"));

        self.conn
            .execute(
                "INSERT INTO audit_log (id, project_id, event_type, payload_json, prev_hash, entry_hash, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![id, project_id, event_type, payload_json, prev_hash, entry_hash, created_at],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    fn touch_project(&self, project_id: &str) -> Result<(), String> {
        self.conn
            .execute(
                "UPDATE projects SET updated_at = ?1 WHERE id = ?2",
                params![now_iso(), project_id],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_projects(&self) -> Result<Vec<ProjectSummary>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT p.id, p.title, p.template_id, p.updated_at,
                        (SELECT COUNT(*) FROM nodes n WHERE n.project_id = p.id),
                        (SELECT COUNT(*) FROM boneyard b WHERE b.project_id = p.id)
                 FROM projects p
                 ORDER BY p.updated_at DESC",
            )
            .map_err(|e| e.to_string())?;

        let rows = stmt
            .query_map([], |row| {
                Ok(ProjectSummary {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    template_id: row.get(2)?,
                    updated_at: row.get(3)?,
                    node_count: row.get::<_, i64>(4)? as usize,
                    boneyard_count: row.get::<_, i64>(5)? as usize,
                })
            })
            .map_err(|e| e.to_string())?;

        let mut list = Vec::new();
        for r in rows {
            list.push(r.map_err(|e| e.to_string())?);
        }
        Ok(list)
    }

    pub fn create_project(&self, title: &str, template_id: &str) -> Result<ProjectBundle, String> {
        let templates = builtin_templates();
        let tpl = templates
            .into_iter()
            .find(|t| t.id == template_id)
            .ok_or_else(|| format!("Unknown template: {template_id}"))?;

        let project_id = Uuid::new_v4().to_string();
        let now = now_iso();
        let context = NarrativeContext {
            form_type: tpl.form_type.clone(),
            ..Default::default()
        };
        let context_json = serde_json::to_string(&context).map_err(|e| e.to_string())?;

        self.conn
            .execute(
                "INSERT INTO projects (id, title, template_id, context_json, active_leaf_id, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?6)",
                params![project_id, title.trim(), tpl.id, context_json, now, now],
            )
            .map_err(|e| e.to_string())?;

        let mut root_arc_id: Option<String> = None;
        let mut last_node_id: Option<String> = None;

        for (idx, layer) in tpl.default_layers.iter().enumerate() {
            let node_id = Uuid::new_v4().to_string();
            let parent_id = if idx == 0 { None } else { root_arc_id.clone() };
            if idx == 0 {
                root_arc_id = Some(node_id.clone());
            }
            let hash = compute_node_hash(&layer.title, &layer.beat_summary, "", &layer.level);
            self.conn
                .execute(
                    "INSERT INTO nodes (id, project_id, parent_id, level, sort_order, title, beat_summary, body, status, content_hash, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, '', 'draft', ?8, ?9)",
                    params![
                        node_id,
                        project_id,
                        parent_id,
                        layer.level,
                        idx as i64,
                        layer.title,
                        layer.beat_summary,
                        hash,
                        now
                    ],
                )
                .map_err(|e| e.to_string())?;
            last_node_id = Some(node_id);
        }

        if let Some(leaf) = &last_node_id {
            self.conn
                .execute(
                    "UPDATE projects SET active_leaf_id = ?1 WHERE id = ?2",
                    params![leaf, project_id],
                )
                .map_err(|e| e.to_string())?;
        }

        for crit in tpl.default_criteria {
            self.conn
                .execute(
                    "INSERT INTO criteria (id, project_id, name, description, weight, is_default)
                     VALUES (?1, ?2, ?3, ?4, ?5, 1)",
                    params![Uuid::new_v4().to_string(), project_id, crit.name, crit.description, crit.weight],
                )
                .map_err(|e| e.to_string())?;
        }

        self.append_audit(
            &project_id,
            "PROJECT_CREATED",
            serde_json::json!({ "title": title.trim(), "template_id": tpl.id }),
        )?;

        self.load_project(&project_id)
    }

    pub fn load_project(&self, project_id: &str) -> Result<ProjectBundle, String> {
        let project: Project = self
            .conn
            .query_row(
                "SELECT id, title, template_id, context_json, active_leaf_id, created_at, updated_at
                 FROM projects WHERE id = ?1",
                params![project_id],
                |row| {
                    let ctx_str: String = row.get(3)?;
                    let context: NarrativeContext = serde_json::from_str(&ctx_str).unwrap_or_default();
                    Ok(Project {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        template_id: row.get(2)?,
                        context,
                        active_leaf_id: row.get(4)?,
                        created_at: row.get(5)?,
                        updated_at: row.get(6)?,
                    })
                },
            )
            .map_err(|e| format!("Project not found: {e}"))?;

        let mut node_stmt = self
            .conn
            .prepare(
                "SELECT id, project_id, parent_id, level, sort_order, title, beat_summary, body, status, content_hash, updated_at
                 FROM nodes WHERE project_id = ?1 ORDER BY sort_order ASC, updated_at ASC",
            )
            .map_err(|e| e.to_string())?;
        let nodes = node_stmt
            .query_map(params![project_id], |row| {
                Ok(ArcNode {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    parent_id: row.get(2)?,
                    level: row.get(3)?,
                    sort_order: row.get(4)?,
                    title: row.get(5)?,
                    beat_summary: row.get(6)?,
                    body: row.get(7)?,
                    status: row.get(8)?,
                    content_hash: row.get(9)?,
                    updated_at: row.get(10)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let current_arc_hash = compute_project_arc_hash(&project.context, &nodes);

        let mut by_stmt = self
            .conn
            .prepare(
                "SELECT id, project_id, original_parent_id, root_title, root_level, subtree_json, cut_reason, cut_at
                 FROM boneyard WHERE project_id = ?1 ORDER BY cut_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let boneyard = by_stmt
            .query_map(params![project_id], |row| {
                let sub_str: String = row.get(5)?;
                let subtree_nodes: Vec<ArcNode> = serde_json::from_str(&sub_str).unwrap_or_default();
                Ok(BoneyardEntry {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    original_parent_id: row.get(2)?,
                    root_title: row.get(3)?,
                    root_level: row.get(4)?,
                    subtree_nodes,
                    cut_reason: row.get(6)?,
                    cut_at: row.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut cr_stmt = self
            .conn
            .prepare(
                "SELECT id, project_id, name, description, weight, is_default
                 FROM criteria WHERE project_id = ?1 ORDER BY is_default DESC, name ASC",
            )
            .map_err(|e| e.to_string())?;
        let criteria = cr_stmt
            .query_map(params![project_id], |row| {
                Ok(ScoringCriterion {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    name: row.get(2)?,
                    description: row.get(3)?,
                    weight: row.get(4)?,
                    is_default: row.get::<_, i64>(5)? != 0,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut ch_stmt = self
            .conn
            .prepare(
                "SELECT id, project_id, target_node_id, mode, input_hash, response_json, disposition, rationale, created_at
                 FROM challenges WHERE project_id = ?1 ORDER BY created_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let challenges = ch_stmt
            .query_map(params![project_id], |row| {
                let input_hash: String = row.get(4)?;
                let resp_str: String = row.get(5)?;
                let response: ChallengeResponse = serde_json::from_str(&resp_str).unwrap_or(ChallengeResponse {
                    summary: resp_str,
                    strengths: vec![],
                    weaknesses: vec![],
                    comfort_zone_push: String::new(),
                    structural_questions: vec![],
                    recommended_branch_id: None,
                    scores: vec![],
                });
                Ok(ChallengeRecord {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    target_node_id: row.get(2)?,
                    mode: row.get(3)?,
                    is_stale: input_hash != current_arc_hash,
                    input_hash,
                    response,
                    disposition: row.get(6)?,
                    rationale: row.get(7)?,
                    created_at: row.get(8)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut au_stmt = self
            .conn
            .prepare(
                "SELECT id, project_id, event_type, payload_json, prev_hash, entry_hash, created_at
                 FROM audit_log WHERE project_id = ?1 ORDER BY rowid DESC LIMIT 200",
            )
            .map_err(|e| e.to_string())?;
        let audit_log = au_stmt
            .query_map(params![project_id], |row| {
                Ok(AuditEntry {
                    id: row.get(0)?,
                    project_id: row.get(1)?,
                    event_type: row.get(2)?,
                    payload_json: row.get(3)?,
                    prev_hash: row.get(4)?,
                    entry_hash: row.get(5)?,
                    created_at: row.get(6)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        Ok(ProjectBundle {
            project,
            nodes,
            boneyard,
            criteria,
            challenges,
            audit_log,
            current_arc_hash,
        })
    }

    pub fn update_context(&self, project_id: &str, title: &str, context: &NarrativeContext) -> Result<ProjectBundle, String> {
        let context_json = serde_json::to_string(context).map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "UPDATE projects SET title = ?1, context_json = ?2, updated_at = ?3 WHERE id = ?4",
                params![title.trim(), context_json, now_iso(), project_id],
            )
            .map_err(|e| e.to_string())?;
        self.append_audit(
            project_id,
            "CONTEXT_UPDATED",
            serde_json::json!({ "title": title.trim() }),
        )?;
        self.load_project(project_id)
    }

    pub fn set_active_leaf(&self, project_id: &str, leaf_id: Option<&str>) -> Result<ProjectBundle, String> {
        self.conn
            .execute(
                "UPDATE projects SET active_leaf_id = ?1, updated_at = ?2 WHERE id = ?3",
                params![leaf_id, now_iso(), project_id],
            )
            .map_err(|e| e.to_string())?;
        self.load_project(project_id)
    }

    pub fn promote_best_branch(&self, project_id: &str, leaf_id: &str) -> Result<ProjectBundle, String> {
        let bundle = self.load_project(project_id)?;
        let by_id: HashMap<String, ArcNode> = bundle
            .nodes
            .iter()
            .map(|n| (n.id.clone(), n.clone()))
            .collect();

        if !by_id.contains_key(leaf_id) {
            return Err("Target branch leaf node not found".to_string());
        }

        let mut path_ids = HashSet::new();
        let mut curr = Some(leaf_id.to_string());
        while let Some(id) = curr {
            if !path_ids.insert(id.clone()) {
                break;
            }
            curr = by_id.get(&id).and_then(|n| n.parent_id.clone());
        }

        let now = now_iso();
        for node in &bundle.nodes {
            let next_status = if path_ids.contains(&node.id) {
                "selected"
            } else if node.status == "selected" {
                "draft"
            } else {
                node.status.as_str()
            };
            if next_status != node.status {
                self.conn
                    .execute(
                        "UPDATE nodes SET status = ?1, updated_at = ?2 WHERE id = ?3 AND project_id = ?4",
                        params![next_status, now, node.id, project_id],
                    )
                    .map_err(|e| e.to_string())?;
            }
        }

        self.conn
            .execute(
                "UPDATE projects SET active_leaf_id = ?1, updated_at = ?2 WHERE id = ?3",
                params![leaf_id, now, project_id],
            )
            .map_err(|e| e.to_string())?;

        self.append_audit(
            project_id,
            "BEST_BRANCH_PROMOTED",
            serde_json::json!({ "leaf_id": leaf_id, "path_length": path_ids.len() }),
        )?;
        self.load_project(project_id)
    }

    pub fn create_node(
        &self,
        project_id: &str,
        parent_id: Option<&str>,
        level: &str,
        title: &str,
        beat_summary: &str,
        body: &str,
    ) -> Result<(ProjectBundle, String), String> {
        let max_order: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(sort_order), -1) FROM nodes WHERE project_id = ?1 AND parent_id IS ?2",
                params![project_id, parent_id],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;

        let id = Uuid::new_v4().to_string();
        let now = now_iso();
        let hash = compute_node_hash(title, beat_summary, body, level);

        self.conn
            .execute(
                "INSERT INTO nodes (id, project_id, parent_id, level, sort_order, title, beat_summary, body, status, content_hash, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'draft', ?9, ?10)",
                params![id, project_id, parent_id, level, max_order + 1, title, beat_summary, body, hash, now],
            )
            .map_err(|e| e.to_string())?;

        self.touch_project(project_id)?;
        self.append_audit(
            project_id,
            "NODE_CREATED",
            serde_json::json!({ "node_id": id, "level": level, "title": title }),
        )?;
        let bundle = self.load_project(project_id)?;
        Ok((bundle, id))
    }

    pub fn update_node(
        &self,
        project_id: &str,
        node_id: &str,
        title: &str,
        beat_summary: &str,
        body: &str,
        status: &str,
        level: Option<&str>,
    ) -> Result<ProjectBundle, String> {
        let existing_level: String = self
            .conn
            .query_row(
                "SELECT level FROM nodes WHERE id = ?1 AND project_id = ?2",
                params![node_id, project_id],
                |row| row.get(0),
            )
            .map_err(|e| format!("Node not found: {e}"))?;

        let final_level = level.unwrap_or(&existing_level);
        let hash = compute_node_hash(title, beat_summary, body, final_level);
        self.conn
            .execute(
                "UPDATE nodes SET level = ?1, title = ?2, beat_summary = ?3, body = ?4, status = ?5, content_hash = ?6, updated_at = ?7
                 WHERE id = ?8 AND project_id = ?9",
                params![final_level, title, beat_summary, body, status, hash, now_iso(), node_id, project_id],
            )
            .map_err(|e| e.to_string())?;

        self.touch_project(project_id)?;
        self.load_project(project_id)
    }

    pub fn move_node(
        &self,
        project_id: &str,
        node_id: &str,
        direction: &str,
    ) -> Result<ProjectBundle, String> {
        let bundle = self.load_project(project_id)?;
        let target = bundle
            .nodes
            .iter()
            .find(|n| n.id == node_id)
            .cloned()
            .ok_or_else(|| "Node not found".to_string())?;

        let mut siblings: Vec<ArcNode> = bundle
            .nodes
            .into_iter()
            .filter(|n| n.parent_id == target.parent_id)
            .collect();
        siblings.sort_by_key(|n| n.sort_order);

        let pos = siblings
            .iter()
            .position(|n| n.id == node_id)
            .ok_or_else(|| "Sibling position not found".to_string())?;

        let swap_idx = match direction {
            "up" if pos > 0 => pos - 1,
            "down" if pos + 1 < siblings.len() => pos + 1,
            _ => return self.load_project(project_id),
        };
        siblings.swap(pos, swap_idx);

        let now = now_iso();
        for (idx, sib) in siblings.iter().enumerate() {
            self.conn
                .execute(
                    "UPDATE nodes SET sort_order = ?1, updated_at = ?2 WHERE id = ?3 AND project_id = ?4",
                    params![idx as i64, now, sib.id, project_id],
                )
                .map_err(|e| e.to_string())?;
        }
        self.touch_project(project_id)?;
        self.load_project(project_id)
    }

    pub fn fork_node(&self, project_id: &str, source_node_id: &str) -> Result<(ProjectBundle, String), String> {
        let bundle = self.load_project(project_id)?;
        let src = bundle
            .nodes
            .iter()
            .find(|n| n.id == source_node_id)
            .cloned()
            .ok_or_else(|| "Source node not found".to_string())?;

        let new_title = format!("{} (Alt Branch)", src.title);
        self.create_node(
            project_id,
            src.parent_id.as_deref(),
            &src.level,
            &new_title,
            &src.beat_summary,
            &src.body,
        )
    }

    pub fn prune_to_boneyard(
        &self,
        project_id: &str,
        node_id: &str,
        cut_reason: &str,
    ) -> Result<ProjectBundle, String> {
        let bundle = self.load_project(project_id)?;
        let root = bundle
            .nodes
            .iter()
            .find(|n| n.id == node_id)
            .cloned()
            .ok_or_else(|| "Node not found".to_string())?;

        // Collect node and all descendants
        let mut by_parent: HashMap<Option<String>, Vec<ArcNode>> = HashMap::new();
        for n in &bundle.nodes {
            by_parent.entry(n.parent_id.clone()).or_default().push(n.clone());
        }

        let mut subtree = Vec::new();
        let mut stack = vec![root.clone()];
        let mut ids_to_delete = HashSet::new();
        while let Some(curr) = stack.pop() {
            ids_to_delete.insert(curr.id.clone());
            if let Some(children) = by_parent.get(&Some(curr.id.clone())) {
                for c in children {
                    stack.push(c.clone());
                }
            }
            subtree.push(curr);
        }

        let boneyard_id = Uuid::new_v4().to_string();
        let subtree_json = serde_json::to_string(&subtree).map_err(|e| e.to_string())?;
        let now = now_iso();

        self.conn
            .execute(
                "INSERT INTO boneyard (id, project_id, original_parent_id, root_title, root_level, subtree_json, cut_reason, cut_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    boneyard_id,
                    project_id,
                    root.parent_id,
                    root.title,
                    root.level,
                    subtree_json,
                    cut_reason.trim(),
                    now
                ],
            )
            .map_err(|e| e.to_string())?;

        for id in &ids_to_delete {
            self.conn
                .execute(
                    "DELETE FROM nodes WHERE id = ?1 AND project_id = ?2",
                    params![id, project_id],
                )
                .map_err(|e| e.to_string())?;
        }

        if let Some(active) = &bundle.project.active_leaf_id {
            if ids_to_delete.contains(active) {
                self.conn
                    .execute(
                        "UPDATE projects SET active_leaf_id = NULL WHERE id = ?1",
                        params![project_id],
                    )
                    .map_err(|e| e.to_string())?;
            }
        }

        self.touch_project(project_id)?;
        self.append_audit(
            project_id,
            "PRUNED_TO_BONEYARD",
            serde_json::json!({
                "boneyard_id": boneyard_id,
                "root_title": root.title,
                "count": subtree.len(),
                "cut_reason": cut_reason.trim()
            }),
        )?;

        self.load_project(project_id)
    }

    pub fn restore_from_boneyard(
        &self,
        project_id: &str,
        boneyard_id: &str,
        target_parent_id: Option<&str>,
    ) -> Result<ProjectBundle, String> {
        let (original_parent_id, root_title, subtree_json): (Option<String>, String, String) = self
            .conn
            .query_row(
                "SELECT original_parent_id, root_title, subtree_json FROM boneyard WHERE id = ?1 AND project_id = ?2",
                params![boneyard_id, project_id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .map_err(|e| format!("Boneyard item not found: {e}"))?;

        let subtree: Vec<ArcNode> = serde_json::from_str(&subtree_json).map_err(|e| e.to_string())?;
        if subtree.is_empty() {
            return Err("Boneyard entry is empty".to_string());
        }

        // Determine parent for the restored subtree root
        let existing_ids: HashSet<String> = self
            .load_project(project_id)?
            .nodes
            .into_iter()
            .map(|n| n.id)
            .collect();

        let root_parent = match target_parent_id {
            Some(pid) if existing_ids.contains(pid) => Some(pid.to_string()),
            _ => match original_parent_id {
                Some(ref opid) if existing_ids.contains(opid) => Some(opid.clone()),
                _ => None,
            },
        };

        let now = now_iso();
        for (idx, node) in subtree.iter().enumerate() {
            let parent = if idx == 0 {
                root_parent.clone()
            } else {
                node.parent_id.clone()
            };
            self.conn
                .execute(
                    "INSERT OR REPLACE INTO nodes (id, project_id, parent_id, level, sort_order, title, beat_summary, body, status, content_hash, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                    params![
                        node.id,
                        project_id,
                        parent,
                        node.level,
                        node.sort_order,
                        node.title,
                        node.beat_summary,
                        node.body,
                        node.status,
                        node.content_hash,
                        now
                    ],
                )
                .map_err(|e| e.to_string())?;
        }

        self.conn
            .execute(
                "DELETE FROM boneyard WHERE id = ?1 AND project_id = ?2",
                params![boneyard_id, project_id],
            )
            .map_err(|e| e.to_string())?;

        self.touch_project(project_id)?;
        self.append_audit(
            project_id,
            "RESTORED_FROM_BONEYARD",
            serde_json::json!({ "boneyard_id": boneyard_id, "root_title": root_title, "count": subtree.len() }),
        )?;

        self.load_project(project_id)
    }

    pub fn purge_boneyard_item(&self, project_id: &str, boneyard_id: &str) -> Result<ProjectBundle, String> {
        self.conn
            .execute(
                "DELETE FROM boneyard WHERE id = ?1 AND project_id = ?2",
                params![boneyard_id, project_id],
            )
            .map_err(|e| e.to_string())?;
        self.append_audit(
            project_id,
            "BONEYARD_PURGED",
            serde_json::json!({ "boneyard_id": boneyard_id }),
        )?;
        self.load_project(project_id)
    }

    pub fn add_criterion(
        &self,
        project_id: &str,
        name: &str,
        description: &str,
        weight: f64,
    ) -> Result<ProjectBundle, String> {
        self.conn
            .execute(
                "INSERT INTO criteria (id, project_id, name, description, weight, is_default)
                 VALUES (?1, ?2, ?3, ?4, ?5, 0)",
                params![Uuid::new_v4().to_string(), project_id, name.trim(), description.trim(), weight],
            )
            .map_err(|e| e.to_string())?;
        self.touch_project(project_id)?;
        self.load_project(project_id)
    }

    pub fn delete_criterion(&self, project_id: &str, criterion_id: &str) -> Result<ProjectBundle, String> {
        self.conn
            .execute(
                "DELETE FROM criteria WHERE id = ?1 AND project_id = ?2",
                params![criterion_id, project_id],
            )
            .map_err(|e| e.to_string())?;
        self.touch_project(project_id)?;
        self.load_project(project_id)
    }

    pub fn save_challenge(
        &self,
        project_id: &str,
        target_node_id: &str,
        mode: &str,
        input_hash: &str,
        response: &ChallengeResponse,
    ) -> Result<ProjectBundle, String> {
        let id = Uuid::new_v4().to_string();
        let resp_json = serde_json::to_string(response).map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "INSERT INTO challenges (id, project_id, target_node_id, mode, input_hash, response_json, disposition, rationale, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'pending', '', ?7)",
                params![id, project_id, target_node_id, mode, input_hash, resp_json, now_iso()],
            )
            .map_err(|e| e.to_string())?;

        self.append_audit(
            project_id,
            "AI_CHALLENGE_CREATED",
            serde_json::json!({ "challenge_id": id, "mode": mode, "target_node_id": target_node_id }),
        )?;
        self.load_project(project_id)
    }

    pub fn disposition_challenge(
        &self,
        project_id: &str,
        challenge_id: &str,
        disposition: &str,
        rationale: &str,
    ) -> Result<ProjectBundle, String> {
        self.conn
            .execute(
                "UPDATE challenges SET disposition = ?1, rationale = ?2 WHERE id = ?3 AND project_id = ?4",
                params![disposition, rationale.trim(), challenge_id, project_id],
            )
            .map_err(|e| e.to_string())?;
        self.append_audit(
            project_id,
            "CHALLENGE_DISPOSITIONED",
            serde_json::json!({ "challenge_id": challenge_id, "disposition": disposition }),
        )?;
        self.load_project(project_id)
    }

    pub fn backup_to(&self, dest_path: &Path) -> Result<String, String> {
        if let Some(parent) = dest_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut dest = Connection::open(dest_path).map_err(|e| e.to_string())?;
        {
            let backup = rusqlite::backup::Backup::new(&self.conn, &mut dest).map_err(|e| e.to_string())?;
            backup
                .run_to_completion(100, std::time::Duration::from_millis(10), None)
                .map_err(|e| e.to_string())?;
        }
        let check: String = dest
            .query_row("PRAGMA integrity_check", [], |row| row.get(0))
            .map_err(|e| e.to_string())?;
        if check.to_lowercase() != "ok" {
            return Err(format!("Backup integrity check failed: {check}"));
        }
        Ok(dest_path.to_string_lossy().to_string())
    }

    fn insert_seeded_project(
        &self,
        title: &str,
        template_id: &str,
        context: NarrativeContext,
        seed_nodes: Vec<(String, Option<String>, &str, i64, &str, &str, &str, &str)>,
        active_leaf_id: &str,
        criteria_seeds: Vec<(&str, &str, f64, i64)>,
        boneyard_seeds: Vec<(String, &str, &str, &str, &str)>,
        challenge_target_id: &str,
        challenge_mode: &str,
        challenge_resp: ChallengeResponse,
        challenge_disposition: &str,
        challenge_rationale: &str,
    ) -> Result<ProjectBundle, String> {
        let project_id = Uuid::new_v4().to_string();
        let now = now_iso();
        let context_json = serde_json::to_string(&context).map_err(|e| e.to_string())?;

        self.conn
            .execute(
                "INSERT INTO projects (id, title, template_id, context_json, active_leaf_id, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?6)",
                params![project_id, title, template_id, context_json, now, now],
            )
            .map_err(|e| e.to_string())?;

        let node_count = seed_nodes.len();
        for (id, pid, level, order, n_title, beat, body, status) in &seed_nodes {
            let hash = compute_node_hash(n_title, beat, body, level);
            self.conn
                .execute(
                    "INSERT INTO nodes (id, project_id, parent_id, level, sort_order, title, beat_summary, body, status, content_hash, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                    params![id, project_id, pid, level, order, n_title, beat, body, status, hash, now],
                )
                .map_err(|e| e.to_string())?;
        }

        self.conn
            .execute(
                "UPDATE projects SET active_leaf_id = ?1 WHERE id = ?2",
                params![active_leaf_id, project_id],
            )
            .map_err(|e| e.to_string())?;

        for (name, desc, weight, is_def) in criteria_seeds {
            self.conn
                .execute(
                    "INSERT INTO criteria (id, project_id, name, description, weight, is_default)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![Uuid::new_v4().to_string(), project_id, name, desc, weight, is_def],
                )
                .map_err(|e| e.to_string())?;
        }

        let by_count = boneyard_seeds.len();
        for (orig_pid, b_title, b_beat, b_body, cut_reason) in boneyard_seeds {
            let by_node = ArcNode {
                id: Uuid::new_v4().to_string(),
                project_id: project_id.clone(),
                parent_id: Some(orig_pid.clone()),
                level: "chunk".to_string(),
                sort_order: 9,
                title: b_title.to_string(),
                beat_summary: b_beat.to_string(),
                body: b_body.to_string(),
                status: "draft".to_string(),
                content_hash: Uuid::new_v4().to_string(),
                updated_at: now.clone(),
            };
            let by_json = serde_json::to_string(&vec![by_node]).unwrap_or_default();
            self.conn
                .execute(
                    "INSERT INTO boneyard (id, project_id, original_parent_id, root_title, root_level, subtree_json, cut_reason, cut_at)
                     VALUES (?1, ?2, ?3, ?4, 'chunk', ?5, ?6, ?7)",
                    params![Uuid::new_v4().to_string(), project_id, orig_pid, b_title, by_json, cut_reason, now],
                )
                .map_err(|e| e.to_string())?;
        }

        let bundle_before_ch = self.load_project(&project_id)?;
        self.conn
            .execute(
                "INSERT INTO challenges (id, project_id, target_node_id, mode, input_hash, response_json, disposition, rationale, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    Uuid::new_v4().to_string(),
                    project_id,
                    challenge_target_id,
                    challenge_mode,
                    bundle_before_ch.current_arc_hash,
                    serde_json::to_string(&challenge_resp).unwrap_or_default(),
                    challenge_disposition,
                    challenge_rationale,
                    now
                ],
            )
            .map_err(|e| e.to_string())?;

        self.append_audit(
            &project_id,
            "SAMPLE_MULTIVERSE_LOADED",
            serde_json::json!({ "title": title, "nodes": node_count, "boneyard": by_count }),
        )?;

        self.load_project(&project_id)
    }

    pub fn seed_sample_project(&self, sample_id: &str) -> Result<ProjectBundle, String> {
        match sample_id {
            "climate_speech" => self.seed_climate_speech(),
            "policy_doc" => self.seed_policy_doc(),
            "elevator_pitch" => self.seed_elevator_pitch(),
            _ => self.seed_salt_ledger(),
        }
    }

    fn seed_salt_ledger(&self) -> Result<ProjectBundle, String> {
        let context = NarrativeContext {
            form_type: "story".to_string(),
            audience: "Literary & speculative fiction readers who value moral ambiguity".to_string(),
            tone_voice: "Taut, atmospheric, maritime noir; sparse dialogue, sensory weather".to_string(),
            stakes: "Harbor master Mara must choose between burning the quarantine ledger or exposing her brother's ship before dawn".to_string(),
            themes: "Complicity vs. duty, memory, inherited debt".to_string(),
            non_negotiables: "No last-minute rescue; Mara's choice must carry irreversible personal cost".to_string(),
            notes: "Setting: Winter tide in Port Vesper, 1924. Gaslight pier, foghorn, bell buoy.".to_string(),
        };

        let arc_id = Uuid::new_v4().to_string();
        let ch1_id = Uuid::new_v4().to_string();
        let ch1_c1_id = Uuid::new_v4().to_string();
        let ch2a_id = Uuid::new_v4().to_string();
        let ch2a_c1_id = Uuid::new_v4().to_string();
        let ch2b_id = Uuid::new_v4().to_string();
        let ch2b_c1_id = Uuid::new_v4().to_string();
        let ch3_a_id = Uuid::new_v4().to_string();
        let ch3_b_id = Uuid::new_v4().to_string();

        let seed_nodes = vec![
            (arc_id.clone(), None, "arc", 0, "The Salt Ledger — Master Arc", "A winter-night moral reckoning at Port Vesper.", "", "selected"),
            (ch1_id.clone(), Some(arc_id.clone()), "chapter", 0, "1. The Bell Buoy & The Manifest", "Mara discovers her brother's brigantine anchored outside the quarantine line.", "", "selected"),
            (ch1_c1_id.clone(), Some(ch1_id.clone()), "chunk", 0, "1.1 Pier Lanterns", "Establish the cold fog, the ledger, and the arrival.", "The foghorn groaned twice before Mara saw the black hull. Her lantern caught the salt-crusted name on the manifest: The Kestrel. Her brother Tomas had sworn he would never sail north again, yet here he was, drifting just beyond the quarantine chains while the harbor slept.", "selected"),
            (ch2a_id.clone(), Some(ch1_c1_id.clone()), "chapter", 0, "2A. Confrontation on the Skiff (Best)", "Mara rows out alone and learns the cargo isn't contraband—it's survivors.", "", "selected"),
            (ch2a_c1_id.clone(), Some(ch2a_id.clone()), "chunk", 0, "2A.1 Below Deck", "Raise the moral dilemma: signing the manifest dooms the harbor; burning it dooms her career.", "Tomas did not reach for a knife; he reached for the hatch. Below, twelve fever-pale passengers huddled beside damp crates of medicine. 'If you log us at the customs house,' he whispered, 'the magistrate locks the hull until spring.'", "selected"),
            (ch2b_id.clone(), Some(ch1_c1_id.clone()), "chapter", 1, "2B. The Magistrate's Bribe (Alt)", "Candidate branch: Mara goes straight to the corrupt magistrate to bargain.", "", "needs_work"),
            (ch2b_c1_id.clone(), Some(ch2b_id.clone()), "chunk", 0, "2B.1 Office Clock", "Test a political thriller turn (note: risks weakening Mara's agency).", "The magistrate's brass clock ticked very loudly in the very quiet room. He slid a silver coin across the ledger and told her to forget she had seen any ship at all, even though earlier she had already rung the harbor alarm bell.", "needs_work"),
            (ch3_a_id.clone(), Some(ch2a_c1_id.clone()), "chunk", 0, "3A. Ash in the Tide (Best Ending)", "Mara burns the ledger page, takes the blame, and lets the skiffs land.", "She held the manifest corner to the lantern glass until the ink curled black. When the dawn watch arrived, the ledger lay open and empty, and Mara stood beside the mooring bollard with her keys already laid upon the stone.", "selected"),
            (ch3_b_id.clone(), Some(ch2a_c1_id.clone()), "chunk", 1, "3B. The Sealed Chain (Alt Ending)", "Candidate ending: Mara locks the quarantine chain and watches from the tower.", "She turned the iron key twice. From the tower window, the Kestrel's riding light drifted back toward the open sea, smaller than a matchhead.", "draft"),
        ];

        let criteria = vec![
            ("Narrative Tension", "Does each beat raise stakes or deepen uncertainty?", 1.2, 1),
            ("Character Agency", "Do choices drive events rather than coincidence?", 1.0, 1),
            ("Originality", "Does the arc avoid predictable tropes and safe resolutions?", 1.0, 1),
            ("Emotional Payoff", "Does the ending feel earned by the preceding beats?", 1.1, 1),
            ("Moral Ambiguity", "Do both sides of Mara's dilemma carry real human cost?", 1.3, 0),
        ];

        let boneyard = vec![
            (ch1_c1_id.clone(), "Cut: Harbor Tavern Flashback", "Exposition-heavy scene explaining Tomas's childhood debt.", "Ten years ago in the tavern by the drydock, Tomas had promised never to owe a penny to the guild.", "Slowed down the opening tension; better revealed through action in 2A."),
            (ch2a_c1_id.clone(), "Cut: Coast Guard Rescue", "Deus ex machina cutter arrives with pardon papers.", "Suddenly a steam cutter cut through the fog carrying the governor's seal.", "Violated Non-Negotiables (no last-minute rescue)."),
        ];

        let resp = ChallengeResponse {
            summary: "Branch '3A. Ash in the Tide (Best Ending)' is significantly stronger than '2B.1 Office Clock': it keeps Mara's moral agency central and delivers an earned, irreversible cost.".to_string(),
            strengths: vec![
                "2A reframes the stakes from simple smuggling to human lives.".to_string(),
                "3A lands on a concrete, tactile image (burning ledger + keys on stone).".to_string(),
            ],
            weaknesses: vec![
                "Branch 2B undermines Mara's autonomy and introduces a timeline contradiction with the alarm bell.".to_string(),
            ],
            comfort_zone_push: "What if one of the twelve passengers in 2A.1 is someone Mara herself banished from Port Vesper years ago—forcing her to choose between mercy and old resentment?".to_string(),
            structural_questions: vec![
                "Does Tomas know the full cost Mara will pay at dawn, or is he letting her take the fall?".to_string(),
            ],
            recommended_branch_id: Some(ch3_a_id.clone()),
            scores: vec![
                crate::models::CriterionScore { criterion: "Narrative Tension".to_string(), score: 9, rationale: "Ticking-clock dawn deadline sustains pressure.".to_string() },
                crate::models::CriterionScore { criterion: "Moral Ambiguity".to_string(), score: 8, rationale: "Protecting passengers vs. risking a harbor outbreak is genuinely fraught.".to_string() },
            ],
        };

        self.insert_seeded_project(
            "The Salt Ledger (Sample Multiverse)",
            "story",
            context,
            seed_nodes,
            &ch3_a_id,
            criteria,
            boneyard,
            &ch3_a_id,
            "compare",
            resp,
            "accepted",
            "Promoted 2A -> 3A as Best Candidate; keeping 3B for comparison.",
        )
    }

    fn seed_climate_speech(&self) -> Result<ProjectBundle, String> {
        let context = NarrativeContext {
            form_type: "speech_poem".to_string(),
            audience: "Coastal city councilors, port workers, and youth delegates voting on a 2030 climate resilience bond".to_string(),
            tone_voice: "Spoken-word cadence: concrete, urgent, unsentimental, rhythmic".to_string(),
            stakes: "If the bond fails tonight, tidal surge funding slips another 5 years past the 2029 flood-plain threshold".to_string(),
            themes: "Intergenerational ledger, physical infrastructure vs. abstract pledges".to_string(),
            non_negotiables: "No generic 'save the planet' slogans; anchor every claim in local waterlines and real households".to_string(),
            notes: "Target length: 4-minute keynote before the floor vote.".to_string(),
        };

        let arc_id = Uuid::new_v4().to_string();
        let ch1_id = Uuid::new_v4().to_string();
        let ch2a_id = Uuid::new_v4().to_string();
        let ch2b_id = Uuid::new_v4().to_string();
        let ch3a_id = Uuid::new_v4().to_string();
        let ch3b_id = Uuid::new_v4().to_string();

        let seed_nodes = vec![
            (arc_id.clone(), None, "arc", 0, "The High-Water Mark — Keynote Arc", "Move undecided councilors from fiscal hesitation to tonight's infrastructure vote.", "", "selected"),
            (ch1_id.clone(), Some(arc_id.clone()), "chapter", 0, "1. Opening Image: The Chalk Line", "Anchor the room in a physical flood mark on the elementary school wall.", "Three blocks from this chamber, on the brick wall of East Pier Primary, there is a white chalk line four feet above the playground. Nobody drew it for art; the harbor master drew it after November's king tide.", "selected"),
            (ch2a_id.clone(), Some(ch1_id.clone()), "chapter", 0, "2A. Escalation: The Insurance Ledger (Best)", "Translate climate math into household mortgage and dockyard payroll reality.", "We keep calling 2030 a horizon, as if the ocean reads our fiscal calendar. Last month, three marine insurers pulled out of the lower ward. When a welder on Pier 4 cannot insure a roof, the climate crisis has already arrived in the tax base.", "selected"),
            (ch2b_id.clone(), Some(ch1_id.clone()), "chapter", 1, "2B. Escalation: Global PPM Stats (Alt)", "Alternative middle: cite global CO2 ppm and IPCC scenarios.", "Global atmospheric carbon has crossed four hundred and twenty parts per million, and international models project accelerating thermal expansion across every ocean basin.", "needs_work"),
            (ch3a_id.clone(), Some(ch2a_id.clone()), "chunk", 0, "3A. Volta: Who Signs the Delay? (Best Ending)", "Reframe 'delay' as an active expenditure paid by today's children.", "A 'no' vote tonight does not save forty million dollars; it merely invoices our grandchildren with compound interest and saltwater. Vote to build the wall while the chalk is still dry.", "selected"),
            (ch3b_id.clone(), Some(ch2a_id.clone()), "chunk", 1, "3B. Volta: Green Future Pledge (Alt Ending)", "Alternative ending: aspirational call to shared optimism.", "Together we can choose hope over fear and build a greener tomorrow for every citizen.", "draft"),
        ];

        let criteria = vec![
            ("Cadence & Rhythm", "Does it breathe naturally when read aloud?", 1.1, 1),
            ("Imagery", "Are metaphors concrete and fresh rather than abstract?", 1.2, 1),
            ("Emotional Turn", "Does the volta reframe what came before?", 1.2, 1),
            ("Memorability", "Does the closing image echo after it ends?", 1.0, 1),
        ];

        let boneyard = vec![
            (ch1_id.clone(), "Cut: Polar Bear Metaphor", "Generic global warming opening.", "Far away in the Arctic, melting glaciers remind us that the Earth is fragile.", "Too distant from the coastal city council's immediate vote."),
        ];

        let resp = ChallengeResponse {
            summary: "'2A. Escalation: The Insurance Ledger (Best)' → '3A. Volta: Who Signs the Delay? (Best Ending)' is far more persuasive than '2B. Escalation: Global PPM Stats (Alt)' because it ties local fiscal reality directly to the chalk-line opening.".to_string(),
            strengths: vec!["Concrete local imagery (chalk line, Pier 4 welder) avoids cliché.".to_string()],
            weaknesses: vec!["'3B. Volta: Green Future Pledge (Alt Ending)' lapses into generic slogan language.".to_string()],
            comfort_zone_push: "Name the exact opposition argument—say aloud what a fiscally conservative 'no' voter fears most about the bond—and dismantle it in two sentences before the volta.".to_string(),
            structural_questions: vec!["Where is the intentional 2-second silence pause before the final sentence?".to_string()],
            recommended_branch_id: Some(ch3a_id.clone()),
            scores: vec![
                crate::models::CriterionScore { criterion: "Imagery".to_string(), score: 9, rationale: "Chalk line and compound-interest saltwater are vivid.".to_string() },
                crate::models::CriterionScore { criterion: "Emotional Turn".to_string(), score: 9, rationale: "Reframes inaction as an active invoice.".to_string() },
            ],
        };

        self.insert_seeded_project(
            "Climate Speech: The High-Water Mark (Sample)",
            "speech_poem",
            context,
            seed_nodes,
            &ch3a_id,
            criteria,
            boneyard,
            &ch3a_id,
            "compare",
            resp,
            "accepted",
            "Selected 2A -> 3A for spoken cadence and local accountability.",
        )
    }

    fn seed_policy_doc(&self) -> Result<ProjectBundle, String> {
        let context = NarrativeContext {
            form_type: "executive_comm".to_string(),
            audience: "Hospital Clinical Safety Board, Chief Medical Officer, and Healthcare Regulators".to_string(),
            tone_voice: "Formal, precise, unambiguous, audit-ready".to_string(),
            stakes: "Governs deployment of AI-assisted emergency department triage sorting across 4 regional hospitals".to_string(),
            themes: "Human-in-the-loop authority, accountability, fail-safe rollback".to_string(),
            non_negotiables: "AI must never autonomously downgrade acuity or discharge a patient without clinician sign-off".to_string(),
            notes: "Policy ID: POL-CLN-2026-04.".to_string(),
        };

        let arc_id = Uuid::new_v4().to_string();
        let ch1_id = Uuid::new_v4().to_string();
        let ch2_id = Uuid::new_v4().to_string();
        let ch3a_id = Uuid::new_v4().to_string();
        let ch3b_id = Uuid::new_v4().to_string();
        let ch4_id = Uuid::new_v4().to_string();

        let seed_nodes = vec![
            (arc_id.clone(), None, "arc", 0, "AI Triage Governance Policy Arc", "Establish accountable clinical boundaries before pilot rollout.", "", "selected"),
            (ch1_id.clone(), Some(arc_id.clone()), "chapter", 0, "1. BLUF / Policy Mandate", "State scope, non-delegable clinician authority, and effective date.", "This policy authorizes a 90-day shadowed pilot of AI-assisted triage queuing in Emergency Departments. At no point may the system autonomously assign final acuity, alter care pathways, or delay clinician assessment.", "selected"),
            (ch2_id.clone(), Some(arc_id.clone()), "chapter", 1, "2. Situation & Clinical Risk", "Detail why overcrowding prompted tooling and where silent automation bias occurs.", "Average door-to-triage wait times rose 18% year-over-year. However, retrospective audits show algorithmic risk scores under-weight atypical cardiac presentations in elderly patients.", "selected"),
            (ch3a_id.clone(), Some(ch2_id.clone()), "chapter", 0, "3A. Option: Mandatory Dual Sign-Off & Shadow Audit (Best)", "Require nurse override logging + weekly safety board drift review.", "Every AI priority flag is displayed as advisory only. Triage nurses must record an independent acuity score before viewing the model output, and any discrepancy >1 tier triggers a weekly Clinical Safety Board review.", "selected"),
            (ch3b_id.clone(), Some(ch2_id.clone()), "chapter", 1, "3B. Option: Auto-Route Low-Acuity Queue (Alt)", "Alternative: let AI fast-track green-tier cases without nurse review.", "Low-risk patients scored below 0.15 are automatically routed to fast-track waiting without initial nurse triage.", "needs_work"),
            (ch4_id.clone(), Some(ch3a_id.clone()), "chunk", 0, "4. Recommendation & Rollback Trigger", "Define hard stop criteria and named accountable owner.", "Adopt Option 3A effective Q1. The Chief Nursing Officer holds unilateral authority to suspend the pilot if false-negative escalation exceeds 0.5% in any 7-day window.", "selected"),
        ];

        let criteria = vec![
            ("Precision", "Are claims and thresholds quantified and unambiguous?", 1.2, 1),
            ("Risk Honesty", "Are failure modes and biases surfaced explicitly?", 1.3, 1),
            ("Logical Rigor", "Does the mandate follow from the risk analysis?", 1.0, 1),
            ("Actionability", "Are owners, thresholds, and rollback triggers clear?", 1.1, 1),
        ];

        let boneyard = vec![
            (ch2_id.clone(), "Cut: Vendor Accuracy Claim", "Marketing accuracy figure without cohort breakdown.", "The vendor reports 99.2% overall accuracy across benchmark datasets.", "Unverified aggregate metric; hides subgroup false-negative risk."),
        ];

        let resp = ChallengeResponse {
            summary: "'3A. Option: Mandatory Dual Sign-Off & Shadow Audit (Best)' satisfies the non-negotiable clinician sign-off rule, whereas '3B. Option: Auto-Route Low-Acuity Queue (Alt)' directly violates it.".to_string(),
            strengths: vec!["Clear rollback trigger (0.5% in 7 days) and named authority (CNO).".to_string()],
            weaknesses: vec!["'3B' introduces autonomous acuity routing, contradicting Section 1.".to_string()],
            comfort_zone_push: "What happens during a 3 AM surge when a single triage nurse faces 14 arrivals—does 'record independent score before viewing' create a cognitive bottleneck that encourages rubber-stamping?".to_string(),
            structural_questions: vec!["How is a system outage handled so paper triage resumes in under 60 seconds?".to_string()],
            recommended_branch_id: Some(ch3a_id.clone()),
            scores: vec![
                crate::models::CriterionScore { criterion: "Risk Honesty".to_string(), score: 9, rationale: "Explicitly names atypical cardiac bias.".to_string() },
                crate::models::CriterionScore { criterion: "Actionability".to_string(), score: 9, rationale: "Includes numeric rollback threshold and named owner.".to_string() },
            ],
        };

        self.insert_seeded_project(
            "Policy Document: AI Triage Governance (Sample)",
            "executive_comm",
            context,
            seed_nodes,
            &ch4_id,
            criteria,
            boneyard,
            &ch4_id,
            "logic",
            resp,
            "accepted",
            "Rejected 3B fast-track; retained 3A dual sign-off.",
        )
    }

    fn seed_elevator_pitch(&self) -> Result<ProjectBundle, String> {
        let context = NarrativeContext {
            form_type: "letter".to_string(),
            audience: "Seed-stage climate & industrial infrastructure VCs (60-second spoken pitch)".to_string(),
            tone_voice: "Crisp, confident, zero buzzwords, numbers-first".to_string(),
            stakes: "Securing a 20-minute partner meeting to raise a $2.5M seed round".to_string(),
            themes: "Predictive hardware reliability before catastrophic grid failure".to_string(),
            non_negotiables: "Must state the exact dollar pain, why existing sensors miss it, and current pilot proof in under 140 words".to_string(),
            notes: "Founder pitch for GridPulse.".to_string(),
        };

        let arc_id = Uuid::new_v4().to_string();
        let ch1a_id = Uuid::new_v4().to_string();
        let ch1b_id = Uuid::new_v4().to_string();
        let ch2_id = Uuid::new_v4().to_string();
        let ch3_id = Uuid::new_v4().to_string();

        let seed_nodes = vec![
            (arc_id.clone(), None, "arc", 0, "GridPulse — 60s Seed Pitch", "Hook with catastrophic cost, prove physics-edge detection, close with pilot traction.", "", "selected"),
            (ch1a_id.clone(), Some(arc_id.clone()), "chapter", 0, "1A. Hook: The $40M Transformer Failure (Best)", "Lead with a concrete utility loss event.", "When a regional substation transformer blows, utilities lose up to $40 million in outage penalties and wait 18 months for a replacement—yet 70% of those failures give off micro-arcing signatures weeks before thermal sensors trip.", "selected"),
            (ch1b_id.clone(), Some(arc_id.clone()), "chapter", 1, "1B. Hook: TAM Market Slide (Alt)", "Alternative opener: start with total addressable market size.", "The global smart-grid analytics market is a $12 billion opportunity growing at 14% annually as utilities modernize.", "needs_work"),
            (ch2_id.clone(), Some(ch1a_id.clone()), "chunk", 0, "2. Mechanism & Proof", "Explain the clip-on sensor + live utility traction.", "GridPulse clips onto existing transformer bushings in 15 minutes with zero downtime. Our edge model catches partial-discharge precursors 21 days earlier than SCADA alarms—proven across 140 substations with two regional utilities.", "selected"),
            (ch3_id.clone(), Some(ch2_id.clone()), "chunk", 0, "3. The Ask", "Clear seed raise and milestone.", "We're raising $2.5M to convert four paid pilots into annual fleet contracts covering 1,200 substations.", "selected"),
        ];

        let criteria = vec![
            ("Clarity", "Is the problem and product crystal clear in 15 seconds?", 1.2, 1),
            ("Persuasiveness", "Do the numbers and traction justify a partner meeting?", 1.3, 1),
            ("Voice & Energy", "Does it sound crisp rather than buzzword-heavy?", 1.0, 1),
        ];

        let boneyard = vec![
            (ch2_id.clone(), "Cut: Buzzword Tagline", "Generic AI-powered SaaS phrasing.", "GridPulse is an AI-powered, cloud-native synergistic SaaS platform revolutionizing energy.", "Violates non-negotiables (zero buzzword soup)."),
        ];

        let resp = ChallengeResponse {
            summary: "'1A. Hook: The $40M Transformer Failure (Best)' → '3. The Ask' lands a sharp 60-second arc with concrete unit economics, whereas '1B. Hook: TAM Market Slide (Alt)' sounds generic and buries the urgency.".to_string(),
            strengths: vec!["15-minute clip-on install removes the utility sales-cycle objection immediately.".to_string()],
            weaknesses: vec!["'1B' delays the actual problem by 10 seconds.".to_string()],
            comfort_zone_push: "An infrastructure VC will immediately ask: if utilities are conservative, what is the exact procurement bottleneck keeping those 4 paid pilots from converting today?".to_string(),
            structural_questions: vec!["Can you name the 21-day lead time in a single real prevented outage?".to_string()],
            recommended_branch_id: Some(ch3_id.clone()),
            scores: vec![
                crate::models::CriterionScore { criterion: "Clarity".to_string(), score: 9, rationale: "Problem, install time, and traction are unmistakable.".to_string() },
                crate::models::CriterionScore { criterion: "Persuasiveness".to_string(), score: 8, rationale: "Strong pilot numbers; add procurement conversion timeline.".to_string() },
            ],
        };

        self.insert_seeded_project(
            "Elevator Pitch: GridPulse Seed (Sample)",
            "letter",
            context,
            seed_nodes,
            &ch3_id,
            criteria,
            boneyard,
            &ch3_id,
            "compare",
            resp,
            "accepted",
            "Promoted 1A hook over TAM opener.",
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_project_fork_boneyard_and_stale_hash() {
        let db = Database::open_in_memory().expect("in-memory db");
        let bundle = db.create_project("Test Story", "story").expect("create");
        assert_eq!(bundle.nodes.len(), 5);
        assert_eq!(bundle.criteria.len(), 4);

        let chapter_id = bundle.nodes[1].id.clone();
        let (bundle2, forked_id) = db.fork_node(&bundle.project.id, &chapter_id).expect("fork");
        assert_eq!(bundle2.nodes.len(), 6);

        // Save a challenge and verify it's fresh
        let resp = ChallengeResponse {
            summary: "Strong opening, weak middle.".to_string(),
            strengths: vec!["Clear hook".to_string()],
            weaknesses: vec!["Stakes fade".to_string()],
            comfort_zone_push: "Make the protagonist lose their main ally in Beat 2.".to_string(),
            structural_questions: vec!["What happens if the hero refuses?".to_string()],
            recommended_branch_id: None,
            scores: vec![],
        };
        let bundle3 = db
            .save_challenge(
                &bundle.project.id,
                &forked_id,
                "critique",
                &bundle2.current_arc_hash,
                &resp,
            )
            .expect("save challenge");
        assert!(!bundle3.challenges[0].is_stale);

        // Edit the forked node -> challenge must deterministically become stale
        let bundle4 = db
            .update_node(
                &bundle.project.id,
                &forked_id,
                "1. Revised Hook",
                "Higher stakes",
                "The harbour burned before dawn.",
                "draft",
                None,
            )
            .expect("update node");
        assert!(bundle4.challenges[0].is_stale);

        // Prune to Boneyard & restore
        let bundle5 = db
            .prune_to_boneyard(&bundle.project.id, &forked_id, "Too melodramatic")
            .expect("prune");
        assert_eq!(bundle5.nodes.len(), 5);
        assert_eq!(bundle5.boneyard.len(), 1);
        assert_eq!(bundle5.boneyard[0].cut_reason, "Too melodramatic");

        let by_id = bundle5.boneyard[0].id.clone();
        let bundle6 = db
            .restore_from_boneyard(&bundle.project.id, &by_id, None)
            .expect("restore");
        assert_eq!(bundle6.nodes.len(), 6);
        assert_eq!(bundle6.boneyard.len(), 0);
    }

    #[test]
    fn test_audit_log_hash_chain() {
        let db = Database::open_in_memory().expect("in-memory db");
        let bundle = db.create_project("Letter", "letter").expect("create");
        let bundle = db
            .update_context(
                &bundle.project.id,
                "Letter to Board",
                &NarrativeContext {
                    audience: "Board of Directors".to_string(),
                    ..Default::default()
                },
            )
            .expect("update ctx");
        assert!(bundle.audit_log.len() >= 2);
        // Most recent entry's prev_hash equals older entry's entry_hash
        assert_eq!(bundle.audit_log[0].prev_hash, bundle.audit_log[1].entry_hash);
    }

    #[test]
    fn test_seed_sample_project() {
        let db = Database::open_in_memory().expect("in-memory db");
        let sample = db.seed_sample_project("salt_ledger").expect("seed salt_ledger");
        assert_eq!(sample.nodes.len(), 9);
        assert_eq!(sample.boneyard.len(), 2);
        assert_eq!(sample.criteria.len(), 5);
        assert_eq!(sample.challenges.len(), 1);
        assert!(!sample.challenges[0].is_stale);

        for id in ["climate_speech", "policy_doc", "elevator_pitch"] {
            let s = db.seed_sample_project(id).expect("seed sample");
            assert!(s.nodes.len() >= 5);
            assert!(!s.boneyard.is_empty());
            assert!(!s.challenges.is_empty());
        }
    }
}
