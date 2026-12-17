import type { WritingAid } from './writingAids';
import type { PredictionPreferences, PredictionStatus, WordSuggestion } from './prediction';
import type { RuntimeModule, RuntimeModules } from './runtimeModules';
import type {
  InboxCapture,
  InboxPage,
  CapturePreferences,
  CaptureSelection,
  CaptureTransfer,
} from './inbox';
import type {
  EntityCatalog,
  EntityOperation,
  EntityMergePreview,
  EntityMergeRecord,
} from './entityIdentity';
import type { SavedView } from './savedViews';
import type { NoteEventInput, NoteEvent, NoteEventPage } from './noteActivity';
import type { TagOperation } from './smartTags';
import type { Project, Section, TextPatch, ProjectEntry } from './project';
import type { Settings } from './settings';
import type { Source, SourcePage, Vault } from './sources';
import type { Version, HistoryState, MergePreview, MergeResolution } from './history';
import type { LibraryOperation, ManuscriptOperation } from './library';
import type { Annotation, DocumentAnchor, PassageAction } from './annotations';
import type { Report } from './import';
import type { NoteRef } from './notes';
import type { EntityBatch } from './entities';
import type { MemoryEntity, MemoryResult, SessionContext } from './memory';
import type { EntityDetail } from './entityDetail';
import type { LanguageIssue } from './revision';

export interface VoiceResult {
  text: string;
  raw: string;
  cleaned: boolean;
  candidates?: string[];
}
export interface RevisionResult {
  issues: LanguageIssue[];
  model: string | null;
  languageError: string | null;
  modelError: string | null;
}
export interface SaveReport {
  sections: { id: string; revision: number }[];
  mirrorErrors: { id: string; message: string }[];
}
export interface EntityAnalysis {
  available?: boolean;
  analyzed?: boolean;
  entities?: MemoryEntity[];
  anchorHash?: string;
  pending?: boolean;
  retryMs?: number;
  deferred?: boolean;
  busy?: boolean;
  stale?: boolean;
}
export interface IndexReport {
  errors: string[];
  cancelled?: boolean;
  semantic: boolean;
  indexed?: number;
  removed?: number;
  vectorsIndexed?: number;
}
export interface Requests {
  inboxDraft: {};
  inboxList: { query: string; filed: boolean; offset: number };
  inboxSave: {
    id: string;
    expectedRevision: number;
    operationId: string;
    text: string;
    selection: CaptureSelection;
    sourceSession?: string;
  };
  inboxFinish: { id: string; expectedRevision: number; operationId: string };
  inboxPreferences: { value?: CapturePreferences | null };
  inboxSourceOpen: { id: string; target: 'link' | 'application' };
  inboxSourceImage: { id: string };
  inboxSourceSettings: { permission: 'accessibility' | 'screen' };
  inboxTarget: { projectPath: string };
  inboxTransfer: { operation: CaptureTransfer };
  inboxBackup: { path: string };
  inboxRestore: { path: string };
  projectBackup: { projectPath: string; destination: string };
  projectRestoreCopy: { path: string; destination: string };
  runtimeModules: {};
  installRuntime: { module: RuntimeModule };
  cancelRuntimeInstall: {};
  predictionPreferences: { projectPath?: string; value?: PredictionPreferences };
  predictWord: { projectPath?: string; language: string; context: string };
  predictionFeedback: { projectPath?: string; token: string; epoch: number; accepted: boolean };
  resetPrediction: {};
  forgetPredictionProject: { projectPath: string; forget: boolean };
  captureWindow: { action: 'toggle' | 'main' | 'inbox' };
  appClose: { action: 'quit' | 'hide-main' | 'hide-capture' };
  appReady: {};
  appFlushed: { id: string; error?: string | null };
  globalShortcutRecording: { active: boolean };
  entityMentions: { projectPath: string };
  entityCatalog: { projectPath: string };
  entityOperation: { projectPath: string; revision: number; operation: EntityOperation };
  entityMergePreview: { projectPath: string; source: string; target: string };
  entityMergeHistory: { projectPath: string };
  savedViews: { projectPath: string };
  saveView: { projectPath: string; token: string; view?: SavedView | null; remove?: string | null };
  updateSourceCard: {
    projectPath: string;
    source: string;
    fingerprint: string;
    title: string;
    kind: string;
    aliases: string[];
    body: string;
  };
  appShortcuts: { bindings: Record<string, string | null> };
  smartTagOperation: { projectPath: string; operation: TagOperation };
  noteActivity: { projectPath: string; before?: number | null };
  recordNoteActivity: { projectPath: string; value: NoteEventInput };
  bootstrap: {};
  appLanguage: { value: string };
  annotations: { projectPath: string };
  passageAnnotation: {projectPath: string; branch: string; id: string; action: PassageAction};
  addAnnotation: {
    requestId?: string;
    margin?: boolean;
    document?: DocumentAnchor;
    branch?: string;
    projectPath: string;
    section: string;
    revision: number;
    from: number;
    to: number;
    note: string;
  };
  updateAnnotation: {
    document?: DocumentAnchor;
    branch?: string;
    projectPath: string;
    id: string;
    revision: number;
    note: string;
    done: boolean;
  };
  importPreview: { source: string };
  importIntoProject: { source: string; projectPath: string };
  manuscriptOperation: { projectPath: string; operation: ManuscriptOperation };
  projects: {};
  projectCatalog: { path: string; pinned: boolean; archived: boolean };
  libraryOperation: { operation: LibraryOperation };
  browseSources: {
    query: string;
    vault?: string | null;
    kind?: string | null;
    folder?: string | null;
    offset: number;
  };
  create: { path: string; name: string; vaultPath?: string | null; initialTitle?: string | null; language?: string };
  open: { path: string };
  save: { patches: TextPatch[] };
  add: { parent?: string | null; title: string; kind: string; role?: string | null };
  update: { section: Section };
  reorder: { ids: string[]; id: string; parent?: string | null };
  settings: { value: Partial<Settings>; projectPath?: string; sessionOnly?: boolean };
  previewExternal: { projectPath: string; id: string; branch: string; revision: number };
  resolveExternal: {
    id: string;
    keepLocal: boolean;
    fingerprint?: string;
    pending?: string | null;
    pendingWritingAids?: WritingAid[];
  };
  vaults: {};
  connectVault: { path: string; projectPath?: string; vaultId?: string };
  createOwnedVault: {};
  noteSuggestions: { projectPath: string; query: string };
  classifyCreatedNote: { projectPath: string; id: string; context?: string };
  noteReferences: { projectPath: string; ids: string[] };
  createQuickNote: { projectPath: string; name: string; context?: string };
  createVaultEntity: { kind: string; name: string; description: string };
  vaultScope: { id: string; scope: string[] };
  removeVault: { id: string };
  index: {};
  scan: {};
  cancelIndex: {};
  suggest: { text: string; depth: number; allowEnd: boolean; anchor?: string | null };
  search: { query: string; projectPath?: string; titlesOnly?: boolean };
  source: { id: string };
  sourceFile: { id: string; fingerprint?: string };
  versions: { offset?: number };
  version: { id: string };
  capture: { name: string; scope?: string | null };
  automaticVersion: { projectPath: string; scope: string };
  historyState: { projectPath: string };
  createBranch: { projectPath: string; name: string; fromVersion?: string | null };
  switchBranch: { projectPath: string; id: string };
  promoteVersion: { projectPath: string; id: string; name: string };
  mergePreview: { projectPath: string; source: string };
  mergeBranch: {
    projectPath: string;
    source: string;
    token: string;
    resolutions: MergeResolution[];
  };
  restore: { id: string };
  export: { path: string; format: string; scope?: string | null; projectPath: string; branch?: string; job: string };
  cite: { id: string; payload: unknown };
  enrich: { projectPath: string };
  ignoreEnrichment: { projectPath: string; source: string; evidence?: string | null };
  memoryActivity: { active: boolean };
  memoryStatus: {};
  memoryQueue: {
    projectPath: string;
    section: string;
    node?: string | null;
    revision: number;
    depth: number;
    semantic?: boolean;
  };
  memoryEntities: { projectPath: string; section: string; node?: string | null; revision: number };
  memoryContext: { projectPath: string; section: string; node?: string | null; depth: number };
  inlineEntities: { projectPath: string; section: string; revision: number; autoCreate?: boolean };
  resolveDetectedEntity: {
    projectPath: string;
    section: string;
    revision: number;
    from: number;
    to: number;
    source: string;
  };
  updateSourceAliases: {
    projectPath: string;
    source: string;
    fingerprint: string;
    aliases: string[];
  };
  createDetectedEntity: {
    projectPath: string;
    section: string;
    revision: number;
    from: number;
    to: number;
    kind: string;
  };
  memoryEntity: { projectPath: string; id: string };
  memoryList: { projectPath: string };
  memoryDismiss: { projectPath: string; id: string; hash: string };
  memorySession: { projectPath: string; value?: unknown | null };
  memorySource: { id: string; fingerprint?: string | null };
  engineStatus: {};
  selectionSpeech: { id: string; active: boolean };
  selectionAudio: { id: string; text: string; language: string };
  voiceStatus: {};
  voicePermission: {};
  voicePrepare: {};
  revisionStatus: {};
  revisionCheck: {
    text: string;
    language: string;
    stage?: string;
    before?: string;
    after?: string;
  };
  voiceTranscribe: {
    audio: string;
    language: string;
    live?: boolean;
    before?: string;
    after?: string;
    projectPath?: string | null;
  };
  quit: {};
  cancelExport: { job: string };
  marginPins: { projectPath: string; section: string };
  pinSource: { projectPath: string; section: string; id: string };
  unpinSource: { projectPath: string; section: string; id: string };
  associate: { projectPath: string; section: string; id: string; payload: Source; ifAbsent: boolean };
  links: { projectPath: string; section: string };
}

export interface Responses {
  inboxDraft: InboxCapture & { sourceSession?: string };
  inboxList: InboxPage;
  inboxSave: InboxCapture;
  inboxFinish: InboxCapture;
  inboxPreferences: {
    value: CapturePreferences;
    shortcutError: string | null;
    activeShortcut: string | null;
    sourceAccess: { accessibility: boolean; screen: boolean };
  };
  inboxSourceOpen: boolean;
  inboxSourceImage: string | null;
  inboxSourceSettings: boolean;
  inboxTarget: { projectId: string; branchId: string };
  inboxTransfer: InboxCapture;
  inboxBackup: boolean;
  inboxRestore: string;
  projectBackup: string;
  projectRestoreCopy: string;
  runtimeModules: RuntimeModules;
  installRuntime: boolean;
  cancelRuntimeInstall: boolean;
  predictionPreferences: PredictionStatus;
  predictWord: WordSuggestion | null;
  predictionFeedback: boolean;
  resetPrediction: boolean;
  forgetPredictionProject: boolean;
  captureWindow: boolean;
  appClose: string;
  appReady: boolean;
  appFlushed: boolean;
  globalShortcutRecording: boolean;
  entityMentions: EntityBatch[];
  entityCatalog: EntityCatalog;
  entityOperation: EntityCatalog;
  entityMergePreview: EntityMergePreview;
  entityMergeHistory: EntityMergeRecord[];
  savedViews: { token: string; items: SavedView[] };
  saveView: { token: string; items: SavedView[] };
  updateSourceCard: Source;
  appShortcuts: boolean;
  smartTagOperation: Project;
  noteActivity: NoteEventPage;
  recordNoteActivity: { inserted: boolean; event: NoteEvent };
  bootstrap: Project | null;
  appLanguage: unknown;
  annotations: Annotation[];
  passageAnnotation: Annotation;
  addAnnotation: Annotation;
  updateAnnotation: Annotation;
  importPreview: Report;
  importIntoProject: { project: Project; report: Report };
  manuscriptOperation: Project;
  projects: ProjectEntry[];
  projectCatalog: ProjectEntry[];
  libraryOperation: Project;
  browseSources: SourcePage;
  create: Project;
  open: Project;
  save: SaveReport;
  add: Section[];
  update: Section[];
  reorder: Section[];
  settings: unknown;
  previewExternal: { text: string; fingerprint: string };
  resolveExternal: Project;
  vaults: Vault[];
  connectVault: Vault[];
  createOwnedVault: Vault[];
  noteSuggestions: NoteRef[];
  classifyCreatedNote: { pending?: boolean; source?: Source };
  noteReferences: NoteRef[];
  createQuickNote: Source;
  createVaultEntity: { path: string };
  vaultScope: null;
  removeVault: Vault[];
  index: IndexReport;
  scan: IndexReport;
  cancelIndex: unknown;
  suggest: Source[];
  search: Source[];
  source: Source;
  sourceFile: { url: string; mime: string };
  versions: Version[];
  version: Version;
  capture: Version;
  automaticVersion: Version | null;
  historyState: HistoryState;
  createBranch: Project;
  switchBranch: Project;
  promoteVersion: Version;
  mergePreview: MergePreview;
  mergeBranch: Project;
  restore: Project;
  export: string;
  cite: unknown;
  enrich: { changed: boolean; pending?: boolean };
  ignoreEnrichment: Source;
  memoryActivity: unknown;
  memoryStatus: { available: boolean; entitiesAvailable: boolean };
  memoryQueue: MemoryResult;
  memoryEntities: EntityAnalysis;
  memoryContext: MemoryResult;
  inlineEntities: Omit<EntityBatch, 'section' | 'revision'> & {
    created?: boolean;
    createdSources?: Source[];
  };
  resolveDetectedEntity: Source;
  updateSourceAliases: Source;
  createDetectedEntity: Source;
  memoryEntity: EntityDetail & { unresolved?: boolean };
  memoryList: MemoryEntity[];
  memoryDismiss: unknown;
  memorySession: SessionContext | null;
  memorySource: Source;
  engineStatus: { available: boolean; model?: string; local?: boolean };
  selectionSpeech: boolean;
  selectionAudio: { audio: string; tokens: [number, number][] };
  voiceStatus: { available: boolean; model?: string; local?: boolean };
  voicePermission: unknown;
  voicePrepare: unknown;
  revisionStatus: { available: boolean; model?: boolean; language?: boolean };
  revisionCheck: RevisionResult;
  voiceTranscribe: VoiceResult;
  quit: unknown;
  cancelExport: boolean;
  marginPins: Source[];
  pinSource: Source[];
  unpinSource: Source[];
  associate: boolean | null;
  links: Source[];
}
