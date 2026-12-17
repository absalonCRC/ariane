import { t, useLocale } from '../i18n';
import { useMemo, useState, type RefObject } from 'react';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import type { Section } from '../contracts/project';
import type { Source } from '../contracts/sources';
import { sourceOccurrencePage, type SourceOccurrence } from './occurrences';
export function SourceOccurrences({
  detailsRef,
  source,
  sections,
  contentVersion,
  onLocate,
}: {
  detailsRef?: RefObject<HTMLDetailsElement | null>;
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
  const show = (hits: typeof items, total: number, more: () => void) => (
    <>
      {hits.map((hit) => (
        <button key={hit.key} onClick={() => onLocate(hit)}>
          <strong>
            {hit.title}
            <ArrowUpRight size={14} aria-hidden="true" />
          </strong>
          <span>
            {hit.excerpt.slice(0, hit.excerptOffset)}
            <mark>{hit.kind === 'reference' ? t('Référence') : hit.matched}</mark>
            {hit.excerpt.slice(hit.excerptOffset + hit.matched.replace(/\s+/g, ' ').length)}
          </span>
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
    <details className="source-occurrences" ref={detailsRef}>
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
        <strong>{t('Dans le manuscrit')}</strong>
        <span>
          {t('{0} référence{1}', { 0: counts.reference, 1: counts.reference === 1 ? '' : 's' })}
          {' · '}
          {t(counts.mention === 1 ? '{0} mention' : '{0} mentions', { 0: counts.mention })}
        </span>
        <ChevronRight size={16} aria-hidden="true" />
      </summary>
      {!items.length && <p className="hint">{t('Aucune occurrence dans les textes actuels.')}</p>}
      {counts.reference > 0 && <p className="occurrence-kind">{t('Références explicites')}</p>}
      {show(references, counts.reference, () => setReferenceLimit((n) => n + 12))}
      {counts.mention > 0 && <p className="occurrence-kind">{t('Mentions du nom')}</p>}
      {show(mentions, counts.mention, () => setMentionLimit((n) => n + 12))}
      <p className="hint">
        {t(
          'Les références sont des citations insérées dans le texte. Les mentions sont des noms ou alias repérés littéralement : elles ne confirment ni l’identité ni une association au projet.',
        )}
      </p>
    </details>
  );
}
