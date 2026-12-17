use crate::{history, model::*, project};
use serde::Deserialize;
fn all_revision_stages() -> String {
    "all".into()
}
#[derive(Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Request {
    InboxDraft,
    InboxList {
        query: String,
        filed: bool,
        offset: usize,
    },
    InboxSave {
        id: String,
        expected_revision: i64,
        operation_id: String,
        text: String,
        selection: crate::inbox::model::Selection,
        source_session: Option<String>,
    },
    InboxFinish {
        id: String,
        expected_revision: i64,
        operation_id: String,
    },
    InboxPreferences {
        value: Option<crate::inbox::model::Preferences>,
    },
    InboxSourceOpen {
        id: String,
        target: crate::capture_source::Target,
    },
    InboxSourceImage {
        id: String,
    },
    InboxSourceSettings {
        permission: crate::capture_source::Permission,
    },
    InboxTarget {
        project_path: String,
    },
    InboxTransfer {
        operation: crate::inbox::model::Transfer,
    },
    InboxBackup {
        path: String,
    },
    InboxRestore {
        path: String,
    },
    ProjectBackup {
        project_path: String,
        destination: String,
    },
    ProjectRestoreCopy {
        path: String,
        destination: String,
    },
    RuntimeModules,
    InstallRuntime {
        module: crate::runtime_install::Module,
    },
    CancelRuntimeInstall,
    PredictionPreferences {
        project_path: Option<String>,
        value: Option<crate::prediction::Preferences>,
    },
    PredictWord {
        project_path: Option<String>,
        language: String,
        context: String,
    },
    PredictionFeedback {
        project_path: Option<String>,
        token: String,
        epoch: i64,
        accepted: bool,
    },
    ResetPrediction,
    ForgetPredictionProject {
        project_path: String,
        forget: bool,
    },
    CaptureWindow {
        action: String,
    },
    AppClose {
        action: String,
    },
    AppReady,
    AppFlushed {
        id: String,
        error: Option<String>,
    },
    GlobalShortcutRecording {
        active: bool,
    },
    EntityMentions {
        project_path: String,
    },
    EntityCatalog {
        project_path: String,
    },
    EntityOperation {
        project_path: String,
        revision: u64,
        operation: project::entities::Operation,
    },
    EntityMergePreview {
        project_path: String,
        source: String,
        target: String,
    },
    EntityMergeHistory {
        project_path: String,
    },
    SavedViews {
        project_path: String,
    },
    SaveView {
        project_path: String,
        token: String,
        view: Option<project::saved_views::View>,
        remove: Option<String>,
    },
    UpdateSourceCard {
        project_path: String,
        source: String,
        fingerprint: String,
        title: String,
        kind: String,
        aliases: Vec<String>,
        body: String,
    },
    AppShortcuts {
        bindings: std::collections::BTreeMap<String, Option<String>>,
    },
    SmartTagOperation {
        project_path: String,
        operation: project::tags::Operation,
    },
    Bootstrap,
    NoteActivity {
        project_path: String,
        before: Option<i64>,
    },
    RecordNoteActivity {
        project_path: String,
        value: project::activity::EventInput,
    },
    AppLanguage {
        value: String,
    },
    Annotations {
        project_path: String,
    },
    PassageAnnotation { project_path: String, branch: String, id: String, action: project::annotations::PassageAction },
    AddAnnotation {
        request_id: Option<String>,
        #[serde(default)]
        margin: bool,
        document: Option<project::annotations::DocumentAnchor>,
        branch: Option<String>,
        project_path: String,
        section: String,
        revision: i64,
        from: usize,
        to: usize,
        note: String,
    },
    UpdateAnnotation {
        document: Option<project::annotations::DocumentAnchor>,
        branch: Option<String>,
        project_path: String,
        id: String,
        revision: i64,
        note: String,
        done: bool,
    },
    ImportPreview {
        source: String,
    },
    ImportIntoProject {
        source: String,
        project_path: String,
    },
    ManuscriptOperation {
        project_path: String,
        operation: project::manuscript::Operation,
    },
    Projects,
    ProjectCatalog {
        path: String,
        pinned: bool,
        archived: bool,
    },
    LibraryOperation {
        operation: project::library::Operation,
    },
    BrowseSources {
        query: String,
        vault: Option<String>,
        kind: Option<String>,
        folder: Option<String>,
        offset: usize,
    },
    Create {
        path: String,
        name: String,
        vault_path: Option<String>,
        initial_title: Option<String>,
        language: Option<String>,
    },
    Open {
        path: String,
    },
    Save {
        patches: Vec<TextPatch>,
    },
    Add {
        parent: Option<String>,
        title: String,
        kind: String,
        role: Option<String>,
    },
    Update {
        section: Section,
    },
    Reorder {
        ids: Vec<String>,
        id: String,
        parent: Option<String>,
    },
    Settings {
        project_path: Option<String>,
        #[serde(default)]
        session_only: bool,
        value: serde_json::Value,
    },
    PreviewExternal {
        project_path: String,
        id: String,
        branch: String,
        revision: i64,
    },
    ResolveExternal {
        id: String,
        keep_local: bool,
        pending: Option<String>,
        pending_writing_aids: Option<Vec<crate::model::WritingAid>>,
        fingerprint: Option<String>,
    },
    Vaults,
    ConnectVault {
        path: String,
        project_path: Option<String>,
        vault_id: Option<String>,
    },
    CreateOwnedVault,
    NoteSuggestions {
        project_path: String,
        query: String,
    },
    ClassifyCreatedNote {
        project_path: String,
        id: String,
        #[serde(default)]
        context: String,
    },
    NoteReferences {
        project_path: String,
        ids: Vec<String>,
    },
    CreateQuickNote {
        project_path: String,
        name: String,
        #[serde(default)]
        context: String,
    },
    CreateVaultEntity {
        kind: String,
        name: String,
        description: String,
    },
    VaultScope {
        id: String,
        scope: Vec<String>,
    },
    RemoveVault {
        id: String,
    },
    Index,
    Scan,
    CancelIndex,
    Suggest {
        text: String,
        depth: u8,
        allow_end: bool,
        anchor: Option<String>,
    },
    Search {
        query: String,
        project_path: Option<String>,
        #[serde(default)]
        titles_only: bool,
    },
    Source {
        id: String,
    },
    SourceFile {
        id: String,
        fingerprint: Option<String>,
    },
    Versions {
        #[serde(default)]
        offset: usize,
    },
    Version {
        id: String,
    },
    Capture {
        name: String,
        scope: Option<String>,
    },
    AutomaticVersion {
        project_path: String,
        scope: String,
    },
    HistoryState {
        project_path: String,
    },
    CreateBranch {
        project_path: String,
        name: String,
        from_version: Option<String>,
    },
    SwitchBranch {
        project_path: String,
        id: String,
    },
    PromoteVersion {
        project_path: String,
        id: String,
        name: String,
    },
    MergePreview {
        project_path: String,
        source: String,
    },
    MergeBranch {
        project_path: String,
        source: String,
        token: String,
        resolutions: Vec<history::MergeResolution>,
    },
    Restore {
        id: String,
    },
    Export {
        project_path: Option<String>,
        branch: Option<String>,
        job: Option<String>,
        path: String,
        format: String,
        scope: Option<String>,
    },
    Cite {
        id: String,
        payload: serde_json::Value,
    },
    Enrich {
        project_path: String,
    },
    IgnoreEnrichment {
        project_path: String,
        source: String,
        evidence: Option<String>,
    },
    MemoryActivity {
        active: bool,
    },
    MemoryStatus,
    MemoryQueue {
        project_path: String,
        section: String,
        node: Option<String>,
        revision: i64,
        depth: u8,
        #[serde(default)]
        semantic: bool,
    },
    MemoryEntities {
        project_path: String,
        section: String,
        node: Option<String>,
        revision: i64,
    },
    MemoryContext {
        project_path: String,
        section: String,
        node: Option<String>,
        depth: u8,
    },
    InlineEntities {
        project_path: String,
        section: String,
        revision: i64,
        #[serde(default)]
        auto_create: bool,
    },
    ResolveDetectedEntity {
        project_path: String,
        section: String,
        revision: i64,
        from: usize,
        to: usize,
        source: String,
    },
    UpdateSourceAliases {
        project_path: String,
        source: String,
        fingerprint: String,
        aliases: Vec<String>,
    },
    CreateDetectedEntity {
        project_path: String,
        section: String,
        revision: i64,
        from: usize,
        to: usize,
        kind: String,
    },
    MemoryEntity {
        project_path: String,
        id: String,
    },
    MemoryList {
        project_path: String,
    },
    MemoryDismiss {
        project_path: String,
        id: String,
        hash: String,
    },
    MemorySession {
        project_path: String,
        value: Option<serde_json::Value>,
    },
    MemorySource {
        id: String,
        fingerprint: Option<String>,
    },
    EngineStatus,
    SelectionSpeech { id: String, active: bool },
    SelectionAudio { id: String, text: String, language: String },
    VoiceStatus,
    VoicePermission,
    VoicePrepare,
    RevisionStatus,
    RevisionCheck {
        text: String,
        language: String,
        #[serde(default = "all_revision_stages")]
        stage: String,
        #[serde(default)]
        before: String,
        #[serde(default)]
        after: String,
    },
    VoiceTranscribe {
        audio: String,
        language: String,
        #[serde(default)]
        live: bool,
        #[serde(default)]
        before: String,
        #[serde(default)]
        after: String,
        #[serde(default)]
        project_path: Option<String>,
    },
    Quit,
    CancelExport {
        job: Option<String>,
    },
    MarginPins {
        project_path: String,
        section: String,
    },
    PinSource {
        project_path: String,
        section: String,
        id: String,
    },
    UnpinSource {
        project_path: String,
        section: String,
        id: String,
    },
    Associate {
        project_path: Option<String>,
        section: String,
        id: String,
        payload: serde_json::Value,
        #[serde(default)]
        if_absent: bool,
    },
    Links {
        project_path: Option<String>,
        section: String,
    },
}

#[cfg(test)]
mod tests {
    use super::Request;

    #[test]
    fn association_distinguishes_a_new_link_from_an_explicit_edit() {
        let mut input = serde_json::json!({
            "type": "associate", "section": "scene", "id": "note", "payload": {}
        });
        assert!(matches!(
            serde_json::from_value::<Request>(input.clone()).unwrap(),
            Request::Associate {
                if_absent: false,
                ..
            }
        ));
        input["ifAbsent"] = true.into();
        input["projectPath"] = "/test".into();
        assert!(matches!(
            serde_json::from_value::<Request>(input).unwrap(),
            Request::Associate { if_absent: true, project_path: Some(path), .. } if path == "/test"
        ));
    }

    #[test]
    fn frontend_capture_fixture_preserves_retry_identity_revision_and_selection() {
        let request: Request = serde_json::from_str(include_str!(
            "../../../tests/fixtures/ipc-capture-save.json"
        ))
        .unwrap();
        let Request::InboxSave {
            id,
            expected_revision,
            operation_id,
            text,
            selection,
            ..
        } = request
        else {
            panic!("capture save expected")
        };
        assert_eq!(id, "capture-test");
        assert_eq!(expected_revision, 7);
        assert_eq!(operation_id, "save-test");
        assert_eq!(selection.head, "Été 🌿\n".encode_utf16().count());
        assert_eq!(text, "Été 🌿\nDeuxième ligne");
    }
    #[test]
    fn frontend_relation_fixture_keeps_identity_status_and_provenance_distinct() {
        let request: Request = serde_json::from_str(include_str!(
            "../../../tests/fixtures/ipc-entity-relation.json"
        ))
        .unwrap();
        let Request::EntityOperation {
            project_path,
            revision,
            operation: crate::project::entities::Operation::Relation { relation },
        } = request
        else {
            panic!("relation expected")
        };
        assert_eq!(project_path, "/synthetique");
        assert_eq!(revision, 7);
        assert_eq!(relation.name, "étudie");
        assert_eq!(relation.status, "proposed");
        let p = relation.provenance.unwrap();
        assert_eq!(p.source.as_deref(), Some("source"));
        assert_eq!(p.node.as_deref(), Some("ligne"));
        assert_eq!(p.quote, "Été 🌿");
    }
    #[test]
    fn frontend_save_fixture_preserves_revisions_and_utf16_offsets() {
        let request: Request =
            serde_json::from_str(include_str!("../../../tests/fixtures/ipc-save.json")).unwrap();
        let Request::Save { patches } = request else {
            panic!("Expected save");
        };
        assert_eq!(patches.len(), 1);
        assert_eq!(patches[0].revision, 7);
        assert_eq!(patches[0].text, "Été 🌿\nDeuxième ligne");
        let outline = patches[0].outline.as_ref().unwrap();
        assert_eq!(outline.nodes[1].start, "Été 🌿\n".encode_utf16().count());
        assert_eq!(outline.nodes[1].parent, None);
    }
}
