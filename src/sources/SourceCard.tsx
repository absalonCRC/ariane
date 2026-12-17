import { t, useLocale } from '../i18n';
import { SourceOccurrences } from './SourceOccurrences';
import { ProgressiveMarkdown } from './ProgressiveMarkdown';
import { sourceFields } from './sourceFields';
import type { SourceOccurrence } from './occurrences';
import type { Section } from '../contracts/project';
import { useSharedPanel, type PanelOrigin } from '../components/useSharedPanel';
import { X, Quote, ArrowUpRight, Link2 } from 'lucide-react';
import { useContextMenu } from '../components/ContextMenu';
import { sourceContext, sourceExcerpt } from './contextMenu';
import type { Source } from '../contracts/sources';
import { composeCitation } from './citations';
import type { Settings } from '../contracts/settings';
import { entityTint } from '../enrichment/entityTypes';
import { MarginPinAction, type MarginPinProps } from './MarginPinAction';
export function SourceCard({
  source: s,
  sections = [],
  contentVersion,
  onOccurrence,
  origin,
  onClose,
  onRead,
  onCite,
  onAssociate,
  associated,
  onRegister,
  citationStyle,
  colors,
  marginPin,
}: {
  source: Source;
  sections?: Section[];
  contentVersion?: string;
  onOccurrence?: (hit: SourceOccurrence) => void;
  top?: number;
  origin?: PanelOrigin;
  onClose: () => void;
  onRead: () => void;
  onCite: (s: Source, text: string) => void;
  onAssociate?: () => void;
  associated: boolean;
  onRegister: (s: Source, text: string) => Promise<void>;
  citationStyle: Settings['citationStyle'];
  colors?: Settings['entityColors'];
  marginPin?: MarginPinProps;
}) {
  useLocale();
  const panel = useSharedPanel(origin, s.id, onClose);
  const openMenu = useContextMenu();
  const associationLabel = associated ? t('Ouvrir la préparation') : t('Associer à la préparation');
  const excerpt = sourceExcerpt(s);
  const fields = sourceFields(s, excerpt)
    .filter(([key]) => key.toLowerCase() !== 'tags')
    .slice(0, 5);
  const selected = () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    return text && sel?.anchorNode?.parentElement?.closest('.source-card') ? text : excerpt;
  };
  return (
    <section
      ref={panel}
      className="source-card shared-panel floating entity-tinted"
      data-source-id={s.id}
      style={entityTint(s.kind, colors)}
      onContextMenu={(event) => {
        if ((event.target as HTMLElement).closest('input, textarea, select')) return;
        openMenu(
          event,
          sourceContext(s, {
            quote: selected(),
            onRead,
            onCite: (quote) => onCite(s, quote),
            onAssociate,
            associationLabel,
          }),
        );
      }}
      aria-label={t('Fiche ') + s.title}
    >
      <div className="shared-panel-label" aria-hidden="true">
        {origin?.label ?? s.title}
      </div>
      <button
        className="card-close icon-button"
        aria-label={t('Fermer la fiche')}
        onClick={onClose}
      >
        <X size={14} />
      </button>
      <div className="source-card-heading">
        <span className="source-kind">{t(s.kind)}</span>
        {marginPin && <MarginPinAction {...marginPin} />}
      </div>
      <h2>{s.title}</h2>
      {(fields.length > 0 || s.tags.length > 0) && (
        <dl>
          {fields.map(([k, v]) => (
            <div key={k}>
              <dt>
                {t(k)}
                {s.enrichment?.fields.some((f) => f.field === k && f.status === 'derived') && (
                  <small className="derived-label">{t(' · manuscrit')}</small>
                )}
              </dt>
              <dd>
                {Array.isArray(v)
                  ? v.join(', ')
                  : typeof v === 'object'
                    ? JSON.stringify(v)
                    : String(v)}
              </dd>
            </div>
          ))}
          {s.tags.length > 0 && (
            <div>
              <dt>{t('Tags')}</dt>
              <dd>{s.tags.map((t) => '#' + t).join(' ')}</dd>
            </div>
          )}
        </dl>
      )}
      <div
        className="source-excerpt"
        onDragStart={(e) => {
          const quote = selected();
          const value = composeCitation(s, quote, citationStyle);
          void onRegister(s, quote);
          e.dataTransfer.setData('application/x-ariane-citation', value);
          e.dataTransfer.setData('text/plain', value);
        }}
      >
        {!excerpt ? (
          t('Cette source est une pièce jointe.')
        ) : s.kind === 'PDF' || s.kind === 'Image' ? (
          excerpt
        ) : (
          <ProgressiveMarkdown text={excerpt} />
        )}
      </div>
      {s.enrichment && (
        <button className="enrichment-summary" onClick={onRead}>
          {t('Références liées · {0} instance(s){1}', {
            0: s.enrichment.passages.length,
            1:
              s.enrichment.fields.some((f) => f.status === 'conflict') &&
              t(' · valeurs à vérifier'),
          })}
        </button>
      )}
      {onOccurrence && (
        <SourceOccurrences
          key={s.id}
          source={s}
          sections={sections}
          contentVersion={contentVersion}
          onLocate={onOccurrence}
        />
      )}
      <p className="source-path">
        {s.path}
        {s.page && ` · p. ${s.page}`}
      </p>
      <footer className="source-card-footer">
        <button className="associate-source" disabled={!onAssociate} onClick={onAssociate}>
          {associationLabel}
        </button>
        <div className="source-actions">
          <button onClick={onRead}>
            <ArrowUpRight size={12} />
            {t('Ouvrir la note')}
          </button>
          <button onClick={() => onCite(s, selected())}>
            <Quote size={12} />
            {t('Citer')}
          </button>
          <button aria-label={t('Insérer une référence')} onClick={() => onCite(s, '')}>
            <Link2 size={12} />
          </button>
        </div>
      </footer>
    </section>
  );
}
