use super::section;
use super::{database, hash, load_unlocked};
use crate::{
    error::{AppResult, Result},
    model::*,
};
use rusqlite::{params, Connection, TransactionBehavior};
use std::path::Path;
pub(crate) fn scene_disk(root: &super::io::Dir, id: &str) -> Result<Option<String>> {
    super::validate_id(id)?;
    match root.child("manuscrit", false)? {
        Some(dir) => dir.read(&format!("{id}.md")),
        None => Ok(None),
    }
}

pub(super) fn mirror(root: &super::io::Dir, c: &Connection, s: &Section) -> Result<()> {
    super::validate_id(&s.id)?;
    let dir = root
        .child("manuscrit", true)?
        .ok_or("Dossier manuscrit inaccessible.")?;
    dir.write_atomic(&format!("{}.md", s.id), &s.text)?;
    c.execute(
        "UPDATE sections SET mirror=? WHERE id=?",
        params![hash(&s.text), s.id],
    )
    .app()?;
    c.execute("DELETE FROM mirror_pending WHERE id=?", [&s.id])
        .app()?;
    Ok(())
}

pub(super) fn validate_disk(
    root: &super::io::Dir,
    id: &str,
    old: &str,
    mirror: &str,
    pending: Option<&str>,
) -> Result<String> {
    let disk = scene_disk(root, id)?;
    if let Some(text) = &disk {
        let actual = hash(text);
        let expected = pending.unwrap_or(mirror);
        if (!expected.is_empty()
            && actual != expected
            && (pending.is_none() || actual != hash(old)))
            || (pending.is_some() && expected.is_empty() && actual != hash(old))
        {
            return Err(format!("EXTERNAL:{id}"));
        }
    }
    Ok(disk.map(|text| hash(&text)).unwrap_or_default())
}

#[derive(serde::Serialize)]
pub(crate) struct ExternalPreview {
    pub text: String,
    pub fingerprint: String,
}

const STALE: &str = "Le texte a changé depuis la comparaison. Actualisez les deux versions.";

fn fingerprint(root: &Path, branch: &str, scene: &Section, disk: &str) -> Result<String> {
    // Two copies of a project can contain identical scene and branch ids.
    let identity = serde_json::to_string(&(
        root.to_string_lossy(),
        branch,
        &scene.id,
        scene.revision,
        hash(&scene.text),
        hash(disk),
    ))
    .app()?;
    Ok(hash(&identity))
}

pub(crate) fn preview_external(
    root: &Path,
    id: &str,
    branch: &str,
    revision: i64,
) -> Result<ExternalPreview> {
    super::with_lock(root, || {
        let c = database(root)?;
        let scene = section(&c, id)?.ok_or("Section introuvable")?;
        if scene.kind != "scene"
            || scene.revision != revision
            || crate::history::active_id(&c)? != branch
        {
            return Err(STALE.into());
        }
        let text = scene_disk(&super::io::Dir::open(root)?, id)?.ok_or("Miroir introuvable.")?;
        Ok(ExternalPreview {
            fingerprint: fingerprint(root, branch, &scene, &text)?,
            text,
        })
    })
}

pub fn resolve_external(
    root: &Path,
    id: &str,
    keep_local: bool,
    pending: Option<String>,
    pending_aids: Option<Vec<crate::model::WritingAid>>,
    expected: Option<&str>,
) -> Result<Project> {
    super::with_lock(root, || {
        super::validate_id(id)?;
        let root_dir = super::io::Dir::open(root)?;
        let mut c = database(root)?;
        let mut s = section(&c, id)?.ok_or("Section introuvable")?;
        let disk = scene_disk(&root_dir, id)?.ok_or("Miroir introuvable.")?;
        if let Some(expected) = expected {
            let branch = crate::history::active_id(&c)?;
            if s.kind != "scene" || fingerprint(root, &branch, &s, &disk)? != expected {
                return Err(STALE.into());
            }
        }
        if let Some(aids) = &pending_aids {
            super::writing_aids::validate(pending.as_deref().unwrap_or(&s.text), aids)?;
        }
        // Preserve both versions in a verified recovery directory first.
        let dir = root_dir
            .child("recuperation", true)?
            .ok_or("Dossier de récupération inaccessible.")?;
        dir.write_atomic(
            &format!("{}-{}.md", s.id, uuid::Uuid::new_v4()),
            if keep_local {
                &disk
            } else {
                pending.as_deref().unwrap_or(&s.text)
            },
        )?;
        let tx = c
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .app()?;
        if keep_local {
            if let Some(text) = pending.or_else(|| pending_aids.as_ref().map(|_| s.text.clone())) {
                if text != s.text {
                    s.outline = None;
                    if pending_aids.is_none() {
                        super::writing_aids::detach(&mut s.writing_aids);
                    }
                }
                if let Some(aids) = pending_aids {
                    s.writing_aids = aids;
                }
                s.text = text;
                tx.execute(
                    "UPDATE sections SET text=?,outline=?,writing_aids=?,revision=revision+1 WHERE id=?",
                    params![
                        s.text,
                        s.outline
                            .as_ref()
                            .map(serde_json::to_string)
                            .transpose()
                            .app()?,
                        serde_json::to_string(&s.writing_aids).app()?,
                        id
                    ],
                )
                .app()?;
            }
            tx.execute("INSERT INTO mirror_pending(id,base) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET base=excluded.base", params![id, hash(&disk)]).app()?;
        } else {
            let original = if pending_aids.is_some() {
                pending.as_deref().unwrap_or(&s.text)
            } else {
                &s.text
            };
            if let Some(aids) = pending_aids {
                s.writing_aids = aids;
            }
            if disk != original {
                super::writing_aids::detach(&mut s.writing_aids);
            }
            let outline = if disk == s.text {
                s.outline
                    .as_ref()
                    .map(serde_json::to_string)
                    .transpose()
                    .app()?
            } else {
                None
            };
            tx.execute(
                "UPDATE sections SET text=?,outline=?,writing_aids=?,mirror=?,revision=revision+1 WHERE id=?",
                params![disk, outline, serde_json::to_string(&s.writing_aids).app()?, hash(&disk), id],
            )
            .app()?;
            tx.execute("DELETE FROM mirror_pending WHERE id=?", [id])
                .app()?;
        }
        tx.commit().app()?;
        // A separate application can still edit the file while the copy is saved.
        // Leave the pending base in place so load_unlocked reports that conflict.
        if keep_local && scene_disk(&root_dir, id)?.as_deref() == Some(disk.as_str()) {
            mirror(&root_dir, &c, &s)?;
        }
        load_unlocked(root)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::project::{create, storage::scene_path};
    use std::fs;

    #[test]
    fn external_preview_is_read_only_and_an_outdated_choice_never_replaces_either_text() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let project = create(root, "SYNTHÉTIQUE").unwrap();
        let scene = &project.sections[0];
        let id = &scene.id;
        let path = scene_path(root, id);
        let branch = project.active_branch.as_deref().unwrap();
        fs::write(&path, "La rivière 🌊\n").unwrap();
        let preview = preview_external(root, id, branch, scene.revision).unwrap();
        assert_eq!(preview.text, "La rivière 🌊\n");
        assert!(preview_external(root, id, branch, scene.revision + 1).is_err());
        assert!(preview_external(root, id, "autre", scene.revision).is_err());
        assert!(preview_external(root, "../autre", branch, scene.revision).is_err());
        fs::write(&path, "Le pont").unwrap();
        for keep in [true, false] {
            let result = resolve_external(
                root,
                id,
                keep,
                Some("Le quai".into()),
                None,
                Some(&preview.fingerprint),
            );
            assert_eq!(result.unwrap_err(), STALE);
            assert_eq!(fs::read_to_string(&path).unwrap(), "Le pont");
            let unchanged = section(&database(root).unwrap(), id).unwrap().unwrap();
            assert_eq!(unchanged.revision, scene.revision);
            assert_eq!(unchanged.text, scene.text);
        }
        let copies = root.join("recuperation");
        assert!(!copies.exists() || fs::read_dir(&copies).unwrap().next().is_none());
        let fresh = preview_external(root, id, branch, scene.revision).unwrap();
        let resolved = resolve_external(
            root,
            id,
            true,
            Some("Le quai".into()),
            None,
            Some(&fresh.fingerprint),
        )
        .unwrap();
        assert_eq!(resolved.sections[0].text, "Le quai");
        assert_eq!(fs::read_to_string(&path).unwrap(), "Le quai");
        assert!(resolved.conflicts.is_empty());
        let copy = fs::read_dir(copies).unwrap().next().unwrap().unwrap();
        assert_eq!(fs::read_to_string(copy.path()).unwrap(), "Le pont");
    }

    #[test]
    fn external_preview_is_bound_to_the_scene_revision_and_branch() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let project = create(root, "SYNTHÉTIQUE").unwrap();
        let scene = &project.sections[0];
        let id = &scene.id;
        let branch = project.active_branch.as_deref().unwrap();
        fs::write(scene_path(root, id), "Le matin").unwrap();
        let preview = preview_external(root, id, branch, scene.revision).unwrap();
        let c = database(root).unwrap();
        let apply = || resolve_external(root, id, false, None, None, Some(&preview.fingerprint));
        c.execute(
            "UPDATE meta SET value='other' WHERE key='active_branch'",
            [],
        )
        .unwrap();
        assert_eq!(apply().unwrap_err(), STALE);
        c.execute(
            "UPDATE meta SET value=? WHERE key='active_branch'",
            [branch],
        )
        .unwrap();
        c.execute("UPDATE sections SET revision=revision+1 WHERE id=?", [id])
            .unwrap();
        assert_eq!(apply().unwrap_err(), STALE);
        let fresh = preview_external(root, id, branch, scene.revision + 1).unwrap();
        let resolved =
            resolve_external(root, id, false, None, None, Some(&fresh.fingerprint)).unwrap();
        assert_eq!(resolved.sections[0].text, "Le matin");
        assert!(resolved.conflicts.is_empty());
    }
}
