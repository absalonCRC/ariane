import type { WritingAid } from '../contracts/writingAids';
import type { WritingAidCommand } from './WritingAidDialog';
import { type NoteRef } from '../contracts/notes';
import type { EntityBatch } from '../contracts/entities';
import type { SelectedEntity } from '../enrichment/entityTypes';
import type { Outline, Section } from '../contracts/project';
import type { Settings } from '../contracts/settings';
import type { SelectionActionsProps } from '../components/SelectionToolbar';
import type { InlineAnnotationTools } from '../project/useInlineAnnotations';
import type { WritingPoint } from '../contracts/writingSession';
import { type SectionDraft } from '../project/draft';
import type { SearchDirection, SearchPosition } from './textSearch';
import { type MarkdownFormat } from './formatMarkdown';
import type { SmartTag } from '../contracts/smartTags';
import type { AnnotationTarget } from '../project/annotations';
export type MarginLineAnchor = Pick<AnnotationTarget, 'section' | 'from' | 'to'>;
export interface EntityHover {
  sourceId: string;
  section: string;
  node: string | null;
  from: number;
}
export interface VisibleText {
  cursor?: number;
  text: string;
  from: number;
  allowEnd: boolean;
  paragraphs: {
    line: number;
    text: string;
    top: number;
    from?: number;
    marginAnchor?: MarginLineAnchor;
  }[];
  bounds?: { top: number; bottom: number; right: number };
}
export interface EditorHandle {
  captureMarginLine?: (anchor: MarginLineAnchor, preview: string) => AnnotationTarget | null;
  writingAid: (command: WritingAidCommand) => boolean;
  annotateSelection?: () => boolean;
  captureSpeech: (onChange:()=>void)=>ReturnType<typeof import('./spokenSelection').captureSpeech>;
  revealPassage: (section: string, from: number, quote: string) => boolean;
  revealBlank: (section: string, from: number) => boolean;
  removeSmartTag: (section: string, node: string, tag: string) => boolean;
  setLineProperty: (
    section: string,
    node: string,
    field: string,
    value: import('../contracts/lineProperties').PropertyValue | undefined,
  ) => boolean;
  context: () => { section: string; node: string | null; offset: number; cursor: number } | null;
  writingPoint?: () => WritingPoint | null;
  signalPassage?: () => void;
  holdCaretHeight?: () => () => boolean;
  passageTop: (section:string,offset:number)=>number|null;
  contextTop: (section: string, node: string | null) => number | null;
  highlightMarginMatch: (section: string | null, node: string | null, terms: string[], lineOffset?: number) => void;
  restoreContext: (context: {
    section: string;
    node: string | null;
    offset: number;
    cursor: number;
  }) => boolean;
  insert: (text: string) => void;
  insertCapture: (text: string) => boolean;
  text: () => string;
  focus: () => void;
  selection: () => string;
  cursor: () => number;
  prepareInsertion: () => ((text: string) => boolean) & { before?: string; after?: string };
  prepareCitation: () => (text: string) => boolean;
  passage: () => { section: string; from: number; to: number; text: string } | null;
  revealNode: (id: string) => boolean;
  findText: (query: string, direction?: SearchDirection) => void;
  clearTextSearch: () => void;
  revealMatch: (section: string, from: number | null, query: string, marker?: 'source') => boolean;
  format: (format: MarkdownFormat) => void;
  structure: (
    command: 'indent' | 'outdent' | 'up' | 'down' | 'fold' | 'fold-left' | 'fold-right',
  ) => void;
}
export interface EditorProps {
  onCaptureDrop?: () => void;
  onOutlineDetails?: (section: string, node: string, outline: Outline) => void;
  onTagProperties?: (section: string, node: string, tag: string) => void;
  onRemoveSmartTag?: (section: string, node: string | null, tag: string) => void | Promise<void>;
  smartTags?: SmartTag[];
  tagSections?: Section[];
  createSmartTag?: (name: string) => Promise<SmartTag>;
  onSmartTag?: (id: string) => void;
  onTagWork?: (task: Promise<void>) => void;
  registerTagFlusher?: (flush: () => Promise<void>) => () => void;
  sections: Section[];
  entities?: EntityBatch[];
  searchQuery?: string;
  onSearchPosition?: (position: SearchPosition | null) => void;
  onEntity?: (mention: SelectedEntity) => void;
  onEntityHover?: (mention: EntityHover | null) => void;
  noteLookup?: (query: string) => Promise<NoteRef[]>;
  noteCreate?: (name: string, context: string) => Promise<NoteRef>;
  noteResolve?: (ids: string[]) => Promise<NoteRef[]>;
  sourceVersion?: number;
  onOpenNote?: (id: string) => void;
  onNoteError?: (error: unknown) => void;
  projectPath?: string;
  generation: number;
  readOnly?: boolean;
  settings: Settings;
  immersiveFocus?: boolean;
  focusPreview?: Settings['focus'] | null;
  scrollPreview?: boolean | null;
  onChange: (changes: Map<string, string>, outlines?: Map<string, Outline>, writingAids?: Map<string, WritingAid[]>) => void;
  onDraftChange?: (drafts: Map<string, SectionDraft>) => void;
  onVisible: (value: VisibleText) => void;
  onWords: (words: number) => void;
  onCharacters: (characters: number) => void;
  onLines?: (lines: number) => void;
  onCursor: (cursor: number) => void;
  onTyping: () => void;
  writingBranch?: string;
  lineHeightPreview?: number | null;
  sessionSettings?: () => Settings;
  onSessionChange?: (patch: Partial<Settings>) => void;
  onWritingEdit?: (netWords: number, sections: Set<string>) => void;
  onSearchSources?: (text: string) => void;
  selectionTools?: Pick<SelectionActionsProps, 'reading' | 'onListen' | 'needsVoice'> & {
    hidden?: boolean;
    annotations?: InlineAnnotationTools;
  };
}
