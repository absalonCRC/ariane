use super::{json, AppState, Request};
use crate::error::Result;
use crate::{export, history};
use std::path::{Path, PathBuf};

pub(super) fn handle(
    _app: &tauri::AppHandle,
    state: &AppState,
    root: PathBuf,
    _index: PathBuf,
    request: Request,
) -> Result<serde_json::Value> {
    match request {
        Request::Versions { offset } => json(history::list_page(&root, offset)?),
        Request::Version { id } => json(history::get(&root, &id)?),
        Request::AutomaticVersion {
            project_path,
            scope,
        } => {
            if Path::new(&project_path) != root {
                return Err("Le projet actif a changé.".into());
            }
            json(history::checkpoint(&root, &scope)?.map(|mut version| {
                version.sections.clear();
                version
            }))
        }
        Request::HistoryState { project_path } => {
            if Path::new(&project_path) != root {
                return Err("Le projet actif a changé.".into());
            }
            json(history::history_state(&root)?)
        }
        Request::CreateBranch {
            project_path,
            name,
            from_version,
        } => {
            if Path::new(&project_path) != root {
                return Err("Le projet actif a changé.".into());
            }
            json(history::create_branch(&root, &name, from_version)?)
        }
        Request::SwitchBranch { project_path, id } => {
            if Path::new(&project_path) != root {
                return Err("Le projet actif a changé.".into());
            }
            json(history::switch_branch(&root, &id)?)
        }
        Request::PromoteVersion {
            project_path,
            id,
            name,
        } => {
            if Path::new(&project_path) != root {
                return Err("Le projet actif a changé.".into());
            }
            json(history::promote_version(&root, &id, &name)?)
        }
        Request::MergePreview {
            project_path,
            source,
        } => {
            if Path::new(&project_path) != root {
                return Err("Le projet actif a changé.".into());
            }
            json(history::merge_preview(&root, &source)?)
        }
        Request::MergeBranch {
            project_path,
            source,
            token,
            resolutions,
        } => {
            if Path::new(&project_path) != root {
                return Err("Le projet actif a changé.".into());
            }
            json(history::merge_branch(&root, &source, &token, resolutions)?)
        }
        Request::Capture { name, scope } => json(history::capture(&root, &name, scope)?),
        Request::Restore { id } => json(history::restore(&root, &id)?),
        Request::Export {
            project_path,
            branch,
            job,
            path,
            format,
            scope,
        } => {
            if project_path
                .as_deref()
                .is_some_and(|p| Path::new(p) != root)
            {
                return Err("Le projet actif a changé.".into());
            }
            state.grants.require("export", Path::new(&path))?;
            let cancel = state
                .exports
                .flag(job.as_deref())?
                .ok_or("Export annulé.")?;
            let result = export::export_with_cancel(
                &root,
                &state.resources,
                Path::new(&path),
                &format,
                scope,
                branch.as_deref(),
                &cancel,
            );
            json(result?)
        }
        _ => Err("Action invalide".into()),
    }
}
