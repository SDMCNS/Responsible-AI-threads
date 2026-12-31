mod ai;
mod db;
mod models;
mod templates;

use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{Manager, State};

use crate::db::Database;
use crate::models::{AiSettings, CraftResponse, ModuleTemplate, NarrativeContext, ProjectBundle, ProjectSummary};

struct AppState {
    db: Mutex<Database>,
    db_path: PathBuf,
    ai_settings: Mutex<AiSettings>,
}

#[tauri::command]
fn get_templates() -> Vec<ModuleTemplate> {
    templates::builtin_templates()
}

#[tauri::command]
fn list_projects(state: State<AppState>) -> Result<Vec<ProjectSummary>, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.list_projects()
}

#[tauri::command]
fn create_project(
    state: State<AppState>,
    title: String,
    template_id: String,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.create_project(&title, &template_id)
}

#[tauri::command]
fn load_sample_project(state: State<AppState>, sample_id: String) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.seed_sample_project(&sample_id)
}

#[tauri::command]
fn load_project(state: State<AppState>, project_id: String) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.load_project(&project_id)
}

#[tauri::command]
fn update_context(
    state: State<AppState>,
    project_id: String,
    title: String,
    context: NarrativeContext,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.update_context(&project_id, &title, &context)
}

#[tauri::command]
fn set_active_leaf(
    state: State<AppState>,
    project_id: String,
    leaf_id: Option<String>,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.set_active_leaf(&project_id, leaf_id.as_deref())
}

#[tauri::command]
fn promote_best_branch(
    state: State<AppState>,
    project_id: String,
    leaf_id: String,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.promote_best_branch(&project_id, &leaf_id)
}

#[tauri::command]
fn create_node(
    state: State<AppState>,
    project_id: String,
    parent_id: Option<String>,
    level: String,
    title: String,
    beat_summary: String,
    body: String,
) -> Result<(ProjectBundle, String), String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.create_node(
        &project_id,
        parent_id.as_deref(),
        &level,
        &title,
        &beat_summary,
        &body,
    )
}

#[tauri::command]
fn update_node(
    state: State<AppState>,
    project_id: String,
    node_id: String,
    title: String,
    beat_summary: String,
    body: String,
    status: String,
    level: Option<String>,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.update_node(
        &project_id,
        &node_id,
        &title,
        &beat_summary,
        &body,
        &status,
        level.as_deref(),
    )
}

#[tauri::command]
fn move_node(
    state: State<AppState>,
    project_id: String,
    node_id: String,
    direction: String,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.move_node(&project_id, &node_id, &direction)
}

#[tauri::command]
fn fork_node(
    state: State<AppState>,
    project_id: String,
    source_node_id: String,
) -> Result<(ProjectBundle, String), String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.fork_node(&project_id, &source_node_id)
}

#[tauri::command]
fn prune_to_boneyard(
    state: State<AppState>,
    project_id: String,
    node_id: String,
    cut_reason: String,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.prune_to_boneyard(&project_id, &node_id, &cut_reason)
}

#[tauri::command]
fn restore_from_boneyard(
    state: State<AppState>,
    project_id: String,
    boneyard_id: String,
    target_parent_id: Option<String>,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.restore_from_boneyard(&project_id, &boneyard_id, target_parent_id.as_deref())
}

#[tauri::command]
fn purge_boneyard_item(
    state: State<AppState>,
    project_id: String,
    boneyard_id: String,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.purge_boneyard_item(&project_id, &boneyard_id)
}

#[tauri::command]
fn add_criterion(
    state: State<AppState>,
    project_id: String,
    name: String,
    description: String,
    weight: f64,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.add_criterion(&project_id, &name, &description, weight)
}

#[tauri::command]
fn delete_criterion(
    state: State<AppState>,
    project_id: String,
    criterion_id: String,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.delete_criterion(&project_id, &criterion_id)
}

#[tauri::command]
fn get_ai_settings(state: State<AppState>) -> Result<AiSettings, String> {
    let mut settings = state.ai_settings.lock().map_err(|e| e.to_string())?.clone();
    settings.has_gemini_key = ai::load_gemini_key().is_some();
    Ok(settings)
}

#[tauri::command]
fn save_ai_settings(
    state: State<AppState>,
    provider: String,
    lm_studio_url: String,
    lm_studio_model: String,
    gemini_model: String,
    gemini_api_key: Option<String>,
) -> Result<AiSettings, String> {
    if let Some(key) = gemini_api_key {
        ai::store_gemini_key(&key)?;
    }
    let mut guard = state.ai_settings.lock().map_err(|e| e.to_string())?;
    guard.provider = provider;
    guard.lm_studio_url = lm_studio_url;
    guard.lm_studio_model = lm_studio_model;
    guard.gemini_model = gemini_model;
    guard.has_gemini_key = ai::load_gemini_key().is_some();
    Ok(guard.clone())
}

#[tauri::command]
async fn list_lm_studio_models(base_url: String) -> Result<Vec<String>, String> {
    ai::fetch_lm_studio_models(&base_url).await
}

#[tauri::command]
async fn run_challenge(
    state: State<'_, AppState>,
    project_id: String,
    target_node_id: String,
    mode: String,
) -> Result<ProjectBundle, String> {
    let (bundle, settings) = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let bundle = db.load_project(&project_id)?;
        let mut settings = state.ai_settings.lock().map_err(|e| e.to_string())?.clone();
        settings.has_gemini_key = ai::load_gemini_key().is_some();
        (bundle, settings)
    };

    let response = ai::run_ai_challenge(
        &settings,
        &mode,
        &bundle.project.context,
        &bundle.nodes,
        &target_node_id,
        &bundle.criteria,
    )
    .await?;

    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.save_challenge(
        &project_id,
        &target_node_id,
        &mode,
        &bundle.current_arc_hash,
        &response,
    )
}

#[tauri::command]
async fn run_craft_assist(
    state: State<'_, AppState>,
    project_id: String,
    target_node_id: String,
    craft_mode: String,
    focus_text: String,
) -> Result<CraftResponse, String> {
    let (bundle, settings) = {
        let db = state.db.lock().map_err(|e| e.to_string())?;
        let bundle = db.load_project(&project_id)?;
        let mut settings = state.ai_settings.lock().map_err(|e| e.to_string())?.clone();
        settings.has_gemini_key = ai::load_gemini_key().is_some();
        (bundle, settings)
    };

    let current_body = bundle
        .nodes
        .iter()
        .find(|n| n.id == target_node_id)
        .map(|n| n.body.clone())
        .unwrap_or_default();

    ai::run_craft_assist(
        &settings,
        &craft_mode,
        &bundle.project.context,
        &bundle.nodes,
        &current_body,
        &focus_text,
    )
    .await
}

#[tauri::command]
fn disposition_challenge(
    state: State<AppState>,
    project_id: String,
    challenge_id: String,
    disposition: String,
    rationale: String,
) -> Result<ProjectBundle, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.disposition_challenge(&project_id, &challenge_id, &disposition, &rationale)
}

#[tauri::command]
fn create_backup(state: State<AppState>) -> Result<String, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let ts = chrono::Utc::now().format("%Y%m%d_%H%M%S");
    let backup_dir = state
        .db_path
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("backups");
    let dest = backup_dir.join(format!("threads_backup_{ts}.sqlite"));
    db.backup_to(&dest)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from("."));
            let db_path = app_data_dir.join("threads.sqlite");
            let db = Database::open(&db_path).expect("failed to initialize threads.sqlite");

            // Seed a starter project on first launch
            if db.list_projects().map(|p| p.is_empty()).unwrap_or(false) {
                let _ = db.create_project("Untitled Story Arc", "story");
            }

            let ai_settings = AiSettings {
                provider: "lm_studio".to_string(),
                lm_studio_url: "http://127.0.0.1:1234".to_string(),
                lm_studio_model: String::new(),
                gemini_model: "gemini-2.5-flash".to_string(),
                has_gemini_key: ai::load_gemini_key().is_some(),
            };

            app.manage(AppState {
                db: Mutex::new(db),
                db_path,
                ai_settings: Mutex::new(ai_settings),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_templates,
            list_projects,
            create_project,
            load_sample_project,
            load_project,
            update_context,
            set_active_leaf,
            promote_best_branch,
            create_node,
            update_node,
            move_node,
            fork_node,
            prune_to_boneyard,
            restore_from_boneyard,
            purge_boneyard_item,
            add_criterion,
            delete_criterion,
            get_ai_settings,
            save_ai_settings,
            list_lm_studio_models,
            run_challenge,
            run_craft_assist,
            disposition_challenge,
            create_backup,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Responsible.ai Threads");
}
