import { useMemo } from 'react';
import type { EntityIdentity } from '../contracts/entityIdentity';
import type { EntityRelation } from '../contracts/entityRelations';
import type { Project } from '../contracts/project';

export type EntityDraft = Omit<EntityIdentity, 'aliases'> & { aliases: string };
export type CardDraft = {
  id: string;
  fingerprint: string;
  title: string;
  kind: string;
  aliases: string;
  body: string;
};

export function identityDraft(entity: EntityIdentity): EntityDraft {
  return { ...entity, aliases: entity.aliases.join(', ') };
}

// The page can unmount while consulting the text. Scope edits to the open document.
export function useEntityDrafts(project: Project | null, session: number) {
  const scope = JSON.stringify([project?.path, project?.activeBranch, session]);
  return useMemo(
    () => ({
      scope,
      identities: new Map<string, EntityDraft>(),
      cards: new Map<string, CardDraft>(),
      relations: new Map<string, EntityRelation>(),
    }),
    [scope],
  );
}
export type EntityDrafts = ReturnType<typeof useEntityDrafts>;
