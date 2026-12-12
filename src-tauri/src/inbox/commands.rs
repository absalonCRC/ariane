use super::{backup, storage, transfer};
use crate::{
    api::{AppState, Request},
    capture_source,
    error::{AppResult, Result},
    project,
};
use serde_json::json;
use tauri::Emitter;
pub fn handle(
    app: &tauri::AppHandle,
    state: &AppState,
    request: Request,
) -> Result<serde_json::Value> {
    let _guard = state.inbox.gate.lock().map_err(|e| e.to_string())?;
    let mut c = storage::db(&state.data)?;
    let change = match &request {
        Request::InboxSave { .. } => Some("draft"),
        Request::InboxFinish { .. } => Some("finish"),
        Request::InboxTransfer { .. } => Some("transfer"),
        Request::InboxPreferences { value: Some(_) } => Some("preferences"),
        _ => None,
    };
    let value = match request {
        Request::InboxDraft => {
            let session = state
                .capture_window
                .sources
                .lock()
                .map_err(|e| e.to_string())?
                .latest();
            let mut draft = serde_json::to_value(storage::draft(&mut c)?.summary()).app()?;
            if let Some(session) = session {
                draft["sourceSession"] = json!(session);
            }
            draft
        }
        Request::InboxList {
            query,
            filed,
            offset,
        } => serde_json::to_value(storage::list(&c, &query, filed, offset)?).app()?,
        Request::InboxSave {
            id,
            expected_revision,
            operation_id,
            text,
            selection,
            source_session,
        } => serde_json::to_value(
            storage::save(
                &mut c,
                &id,
                expected_revision,
                &operation_id,
                &text,
                selection,
                || {
                    let session = source_session?;
                    let pending = state
                        .capture_window
                        .sources
                        .lock()
                        .ok()?
                        .pending(&session)?;
                    Some(pending.resolve())
                },
            )?
            .summary(),
        )
        .app()?,
        Request::InboxFinish {
            id,
            expected_revision,
            operation_id,
        } => serde_json::to_value(
            storage::finish(&mut c, &id, expected_revision, &operation_id)?.summary(),
        )
        .app()?,
        Request::InboxPreferences { value } => {
            if let Some(value) = value {
                storage::validate_preferences(&value)?;
                let old = storage::preferences(&c)?;
                crate::capture_window::configure(app, &value)?;
                if let Err(error) = storage::set_preferences(&c, &value) {
                    let _ = crate::capture_window::configure(app, &old);
                    return Err(error);
                }
            }
            json!({"value":storage::preferences(&c)?,"activeShortcut":crate::capture_window::active_shortcut(app)?,"shortcutError":state.capture_window.error.lock().map_err(|e|e.to_string())?.clone(),"sourceAccess":capture_source::permissions()})
        }
        Request::InboxSourceOpen { id, target } => {
            storage::validate_id(&id)?;
            let source = storage::get(&c, &id)?
                .source
                .ok_or("Source de capture indisponible.")?;
            drop(c);
            drop(_guard);
            capture_source::open(&source, target)?;
            json!(true)
        }
        Request::InboxSourceImage { id } => {
            storage::validate_id(&id)?;
            let source = storage::get(&c, &id)?.source;
            if let Some(source) = &source {
                capture_source::validate(source)?;
            }
            json!(source.and_then(|source| source.screenshot))
        }
        Request::InboxSourceSettings { permission } => {
            drop(_guard);
            capture_source::settings(permission)?;
            json!(true)
        }
        Request::InboxTarget { project_path } => {
            let current = state.current.lock().map_err(|e| e.to_string())?;
            let root = current
                .as_ref()
                .filter(|root| root.to_string_lossy() == project_path)
                .ok_or("Le projet actif a changé.")?;
            let database = project::database(root)?;
            json!({"projectId":project::capture_import::identity(root)?,"branchId":crate::history::active_id(&database)?})
        }
        Request::InboxTransfer { operation } => {
            let current = state.current.lock().map_err(|e| e.to_string())?;
            let root = current
                .as_ref()
                .ok_or("Ouvrez un projet pour ranger la capture.")?;
            let _held = state
                .project_guard
                .lock()
                .map_err(|e| e.to_string())?
                .active
                .clone();
            serde_json::to_value(transfer::apply(&c, root, &operation)?.summary()).app()?
        }
        Request::InboxBackup { path } => {
            state
                .grants
                .require("inbox-backup", std::path::Path::new(&path))?;
            backup::snapshot(&c, std::path::Path::new(&path))?;
            json!(true)
        }
        _ => return Err("Commande de réception inconnue.".into()),
    };
    if let Some(kind) = change {
        app.emit(
            "inbox-changed",
            json!({"kind":kind,"id":value.get("id"),"revision":value.get("revision")}),
        )
        .app()?;
    }
    Ok(value)
}
