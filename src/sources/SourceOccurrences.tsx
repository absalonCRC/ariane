import { t, useLocale } from '../i18n';
import { useMemo, useState } from 'react';
import type { Section } from '../contracts/project';
import type { Source } from '../contracts/sources';
import { sourceOccurrencePage, type SourceOccurrence } from './occurrences';
export function SourceOccurrences({
  source,
  sections,
  contentVersion,
  onLocate,
}: {
  source: Source;
  sections: Section[];
  contentVersion?: string;
  onLocate: (hit: SourceOccurrence) => void;
}) {
  const locale = useLocale();
  const [referenceLimit, setReferenceLimit] = useState(12);
  const [mentionLimit, setMentionLimit] = useState(12);
  const { items, counts } = useMemo(
    () =>
      sourceOccurrencePage(sections, source, { reference: referenceLimit, mention: mentionLimit }),
    [sections, source, contentVersion, locale, referenceLimit, mentionLimit],
  );
  const references = items.filter((hit) => hit.kind === 'reference');
  const mentions = items.filter((hit) => hit.kind === 'mention');
  const show = (hits: SourceOccurrence[], total: number, more: () => void) => (
    <>
      {hits.map((hit) => (
        <button key={hit.key} onClick={() => onLocate(hit)}>
          <strong>{hit.title}</strong>
          <span>{hit.excerpt}</span>
        </button>
      ))}
      {hits.length < total && (
        <button className="occurrences-more" onClick={more}>
          {t('Afficher les suivantes')}
        </button>
      )}
    </>
  );
  return (
    <details className="source-occurrences">
      <summary
        aria-label={t('Dans le manuscrit : {0} et {1}', {
          0: t(counts.reference === 1 ? '{0} référence explicite' : '{0} références explicites', {
            0: counts.reference,
          }),
          1: t(counts.mention === 1 ? '{0} mention du nom' : '{0} mentions du nom', {
            0: counts.mention,
          }),
        })}
      >
        {t('Dans le manuscrit ·')}{' '}
        <span>
          {t('{0} référence{1}', { 0: counts.reference, 1: counts.reference > 1 ? 's' : '' })}
        </span>{' '}
        ·{' '}
        <span>
          {t(counts.mention === 1 ? '{0} mention' : '{0} mentions', { 0: counts.mention })}
        </span>
      </summary>
      <p className="hint">
        {t(
          'Les références sont des citations insérées dans le texte. Les mentions sont des noms ou alias repérés littéralement : elles ne confirment ni l’identité ni une association au projet.',
        )}
      </p>
      {!items.length && <p className="hint">{t('Aucune occurrence dans les textes actuels.')}</p>}
      {counts.reference > 0 && <p className="hint">{t('Références explicites')}</p>}
      {show(references, counts.reference, () => setReferenceLimit((n) => n + 12))}
      {counts.mention > 0 && <p className="hint">{t('Mentions du nom')}</p>}
      {show(mentions, counts.mention, () => setMentionLimit((n) => n + 12))}
    </details>
  );
}
