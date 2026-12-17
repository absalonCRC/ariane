export type SaveState = 'saved' | 'editing' | 'saving' | 'error';

export interface ProjectSwitch {
  path: string;
  navigation: 'commands' | 'open-project' | null;
  fromBinder?: boolean;
}

export type Surface =
  | 'none'
  | 'settings'
  | 'preferences'
  | 'profile'
  | 'sources'
  | 'history'
  | 'prepare'
  | 'export'
  | 'projects'
  | 'import'
  | 'manuscript'
  | 'tags'
  | 'entities';
