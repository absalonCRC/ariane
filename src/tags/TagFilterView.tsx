import { useEffect, useMemo, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowLeft } from 'lucide-react';
import type { Project } from '../contracts/project';
import type { SmartTag } from '../contracts/smartTags';
import { t, useLocale } from '../i18n';
import type { TagPassage } from './passages';
import type { EntityBatch } from '../contracts/entities';
import type { PropertyRelation } from '../contracts/lineProperties';
import { TagPassageTable } from './TagPassageTable';
import { tagTableProjection } from './table';

export type PassageFilter =
  | { kind: 'tag'; tag: SmartTag; passages: TagPassage[] }
  | { kind: 'query'; label: string; name?: string; notice?: string; passages: TagPassage[] };

export function TagFilterView({
  project,
  filter,
  onClose,
  onOpen,
  mode = 'text',
  batches = [],
  onRelation,
  onTag,
  onRemove,
  removalLabel,
  onError,
}: {
  project: Project;
  filter: PassageFilter;
  onClose: () => void;
  onOpen: (passage: TagPassage) => void;
  mode?: 'text' | 'table';
  batches?: EntityBatch[];
  onRelation: (relation: PropertyRelation) => void;
  onTag: (id: string) => void;
  onRemove?: (assignment: import('./model').EffectiveTag) => void | Promise<void>;
  removalLabel?: (assignment: import('./model').EffectiveTag) => string;
  onError?: (error: unknown) => void;
}) {
  useLocale();
  const { passages } = filter;
  const sectionCount = new Set(passages.map((p) => p.section)).size;
  const notice = filter.kind === 'query' ? filter.notice : undefined;
  const close = useRef<HTMLButtonElement>(null);
  const table = useMemo(
    () => (mode === 'table' && passages.length ? tagTableProjection(project, passages, batches) : null),
    [mode, project, passages, batches],
  );
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section
      className="manuscript-column tag-filter-view"
      data-mode={mode}
      style={
        table?.columns.length
          ? ({ '--column-width': table.preferredWidth + 'px' } as React.CSSProperties)
          : undefined
      }
      aria-label={
        filter.kind === 'query' ? t('Recherche structurée') : t('Vue filtrée par smart-tag')
      }
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="tag-filter-header">
        <button ref={close} onClick={onClose}>
          <ArrowLeft size={15} />
          {t('Revenir au texte')}
        </button>
        <h1>
          {filter.kind === 'query' ? (
            filter.name || filter.label
          ) : (
            <span
              className="smart-tag"
              style={{ '--tag-color': filter.tag.color } as React.CSSProperties}
            >
              #{filter.tag.name}
            </span>
          )}
        </h1>
        <p>
          {t('{0} passage{1} dans {2} texte{3}', {
            0: passages.length,
            1: passages.length === 1 ? '' : 's',
            2: sectionCount,
            3: sectionCount === 1 ? '' : 's',
          })}
        </p>
        {passages.length > 0 && (
          <p className="hint">{t('Ouvrez un passage pour le modifier dans le texte.')}</p>
        )}
        {notice && (
          <p className="hint" role="status">
            {notice}
          </p>
        )}
      </header>
      {!passages.length && !notice && (
        <p className="hint">
          {t(
            filter.kind === 'query'
              ? 'Aucun passage ne correspond à cette recherche.'
              : 'Aucun passage ne porte ce smart-tag.',
          )}
        </p>
      )}
      {table ? (
        <TagPassageTable
          project={project}
          table={table}
          onPassage={onOpen}
          onRelation={onRelation}
          onTag={onTag}
          onRemove={onRemove}
          removalLabel={removalLabel}
          onError={onError}
        />
      ) : (
        passages.map((passage, index) => (
          <article
            className="tag-filter-passage"
            key={passage.section + ':' + (passage.node ?? passage.from)}
          >
            {(index === 0 || passages[index - 1].section !== passage.section) && (
              <h2>{passage.title}</h2>
            )}
            <div
              className="tag-filter-original"
              role="button"
              tabIndex={0}
              aria-description={passage.text.trim().slice(0, 120) || t('Passage vide')}
              aria-label={t('Ouvrir le passage original dans {0}', { 0: passage.title })}
              onClick={() => onOpen(passage)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onOpen(passage);
                }
              }}
            >
              {passage.text.trim() ? (
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a: ({ children }) => <span>{children}</span>,
                    img: ({ alt }) => <span>{alt || t('Image')}</span>,
                  }}
                >
                  {passage.text}
                </ReactMarkdown>
              ) : (
                <p className="hint">{t('Passage vide')}</p>
              )}
            </div>
          </article>
        ))
      )}
    </section>
  );
}
