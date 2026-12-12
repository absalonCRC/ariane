import type { WritingAid } from './writingAids';
import type { Settings } from './settings';
import type { SmartTag } from './smartTags';
export type GoalUnit = 'words' | 'characters' | 'sentences' | 'chapters';
export interface OutlineNode {
  properties?: import('./lineProperties').LineProperties;
  propertyConflicts?: Record<string, import('./lineProperties').PropertyValue[]>;
  tagIds?: string[];
  id: string;
  parent: string | null;
  start: number;
}

export interface Outline {
  version: 1;
  nodes: OutlineNode[];
}

export interface Section {
  properties?: import('./lineProperties').LineProperties;
  writingAids?: WritingAid[];
  tagIds?: string[];
  id: string;
  parent: string | null;
  title: string;
  kind: 'folder' | 'chapter' | 'scene';
  position: number;
  text: string;
  revision: number;
  synopsis: string;
  status: string;
  goal: number;
  goalUnit?: GoalUnit;
  outline?: Outline | null;
  role?: 'manuscript' | 'note';
  trashed?: boolean;
  included?: boolean;
}

export interface Project {
  activeBranch?: string;
  smartTags?: SmartTag[];
  path: string;
  name: string;
  sections: Section[];
  settings: Partial<Settings>;
  recovered: boolean;
  trash?: Section[];
  canUndoStructure?: boolean;
  conflicts?: string[];
}

export interface TextPatch {
  writingAids?: WritingAid[];
  id: string;
  revision: number;
  text: string;
  outline?: Outline | null;
}

export interface ProjectEntry {
  path: string;
  name: string;
  lastOpened: string;
  pinned: boolean;
  archived: boolean;
  available: boolean;
}
