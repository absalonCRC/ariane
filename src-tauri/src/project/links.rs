use crate::{
    error::{AppResult, Result},
    project::database,
};
use std::path::Path;
pub fn associate(
    root: &Path,
    section: &str,
    id: &str,
    payload: serde_json::Value,
    if_absent: bool,
) -> Result<bool> {
    let written = database(root)?
        .execute(
            "INSERT INTO links(section,source,payload) VALUES(?,?,?)
             ON CONFLICT(section,source) DO UPDATE SET payload=excluded.payload WHERE NOT ?",
            rusqlite::params![section, id, payload.to_string(), if_absent],
        )
        .app()?;
    Ok(written != 0)
}
pub fn links(root: &Path, section: &str) -> Result<Vec<serde_json::Value>> {
    let c = database(root)?;
    let mut q = c
        .prepare("SELECT payload FROM links WHERE section=?")
        .app()?;
    let rows = q.query_map([section], |r| r.get::<_, String>(0)).app()?;
    let mut out = vec![];
    for v in rows {
        out.push(serde_json::from_str(&v.app()?).app()?)
    }
    Ok(out)
}

fn pin_database(root: &Path, section: &str) -> Result<rusqlite::Connection> {
    let c = database(root)?;
    let scene = super::section(&c, section)?.ok_or("Texte introuvable.")?;
    if scene.kind != "scene" || scene.trashed {
        return Err("Choisissez un texte ouvert pour ajouter une fiche.".into());
    }
    c.execute_batch("CREATE TABLE IF NOT EXISTS margin_pins(section TEXT,source TEXT,PRIMARY KEY(section,source));").app()?;
    Ok(c)
}

// A pin points to the live source. Only an explicit association creates a private copy.
pub fn margin_pins(root: &Path, section: &str) -> Result<Vec<String>> {
    let c = pin_database(root, section)?;
    let mut q = c
        .prepare("SELECT source FROM margin_pins WHERE section=? ORDER BY rowid")
        .app()?;
    let rows = q.query_map([section], |row| row.get(0)).app()?;
    rows.collect::<std::result::Result<_, _>>().app()
}

pub fn pin(root: &Path, section: &str, id: &str) -> Result<()> {
    pin_database(root, section)?
        .execute(
            "INSERT OR IGNORE INTO margin_pins(section,source) VALUES(?,?)",
            [section, id],
        )
        .app()?;
    Ok(())
}

pub fn unpin(root: &Path, section: &str, id: &str) -> Result<()> {
    pin_database(root, section)?
        .execute(
            "DELETE FROM margin_pins WHERE section=? AND source=?",
            [section, id],
        )
        .app()?;
    Ok(())
}

pub fn cite(root: &Path, id: &str, payload: serde_json::Value) -> Result<()> {
    database(root)?
        .execute(
            "INSERT OR REPLACE INTO citations VALUES(?,?)",
            rusqlite::params![id, payload.to_string()],
        )
        .app()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{project, vaults};
    #[test]
    fn pins_survive_reopening_and_removal_keeps_the_source_and_other_links() {
        let temp = tempfile::tempdir().unwrap();
        vaults::create_project(temp.path(), "Test", None).unwrap();
        let scene = project::load(temp.path())
            .unwrap()
            .sections
            .into_iter()
            .find(|s| s.kind == "scene")
            .unwrap();
        let file = vaults::create_entity(temp.path(), "lieu", "Toulouse", "").unwrap();
        let index = temp.path().join("sources.sqlite");
        let source = vaults::index_created_entity(temp.path(), &index, &file).unwrap();
        associate(
            temp.path(),
            &scene.id,
            "other",
            serde_json::json!({"id":"other"}),
            true,
        )
        .unwrap();
        pin(temp.path(), &scene.id, &source.id).unwrap();
        assert_eq!(links(temp.path(), &scene.id).unwrap().len(), 1);
        let mut edited = serde_json::to_value(&source).unwrap();
        edited["text"] = "Notes de préparation".into();
        let original = serde_json::to_value(&source).unwrap();
        assert!(associate(temp.path(), &scene.id, &source.id, original.clone(), true).unwrap());
        assert!(associate(temp.path(), &scene.id, &source.id, edited.clone(), false).unwrap());
        assert!(!associate(temp.path(), &scene.id, &source.id, original, true).unwrap());
        pin(temp.path(), &scene.id, &source.id).unwrap();
        assert!(links(temp.path(), &scene.id).unwrap().contains(&edited));
        assert_eq!(
            margin_pins(temp.path(), &scene.id).unwrap(),
            std::slice::from_ref(&source.id)
        );
        assert_eq!(links(temp.path(), &scene.id).unwrap().len(), 2);
        unpin(temp.path(), &scene.id, &source.id).unwrap();
        assert!(margin_pins(temp.path(), &scene.id).unwrap().is_empty());
        assert_eq!(links(temp.path(), &scene.id).unwrap().len(), 2);
        assert!(file.exists());
        assert!(pin(temp.path(), "missing", &source.id).is_err());
        database(temp.path())
            .unwrap()
            .execute("UPDATE sections SET trashed=1 WHERE id=?", [&scene.id])
            .unwrap();
        assert!(pin(temp.path(), &scene.id, &source.id).is_err());
    }
    #[test]
    fn pins_are_added_to_existing_projects_without_changing_their_schema_version() {
        let temp = tempfile::tempdir().unwrap();
        vaults::create_project(temp.path(), "Test", None).unwrap();
        let scene = project::load(temp.path()).unwrap().sections[0].id.clone();
        let c = database(temp.path()).unwrap();
        let before: i64 = c
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        c.execute_batch("DROP TABLE IF EXISTS margin_pins").unwrap();
        drop(c);
        assert!(margin_pins(temp.path(), &scene).unwrap().is_empty());
        let after: i64 = database(temp.path())
            .unwrap()
            .pragma_query_value(None, "user_version", |r| r.get(0))
            .unwrap();
        assert_eq!(before, after);
    }
}
