import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TextSearch } from 'lucide-react';
import { Dialog } from '../components/Dialog';
import { usePresenceExiting } from '../components/Presence';
import { localizeMessage, t, useLocale } from '../i18n';
import type { ExternalComparison, ProjectController } from './useProject';
import './external-conflict.css';

type Props = {
  id: string;
  compact?: boolean;
  doc: Pick<ProjectController, 'project' | 'previewExternal' | 'resolveExternal'>;
  onResolved: (next?: string) => void;
};

// Keep the comparison linear even when a whole scene has been rewritten.
// A zero-width mark locates the other side of a pure insertion or deletion.
function firstChange(local: string, disk: string, locale: string) {
  if (local === disk) return null;
  let start = 0,
    left = local.length,
    right = disk.length;
  while (start < left && start < right && local[start] === disk[start]) start++;
  if (start && /[\uD800-\uDBFF]/.test(local[start - 1])) start--;
  while (left > start && right > start && local[left - 1] === disk[right - 1]) {
    left--;
    right--;
  }
  // Show “port / pont” as whole words. Inspect only the boundaries and
  // cap the highlight even for a chapter made of a single unbroken token.
  const words = new Intl.Segmenter(locale, { granularity: 'word' });
  const a = words.segment(local);
  const b = words.segment(disk);
  function boundary(segments: Intl.Segments, at: number, side: 'start' | 'end') {
    const part = segments.containing(at);
    if (!part || part.index === at || /^\s/u.test(part.segment) || part.segment.length > 80)
      return at;
    return side === 'start' ? part.index : part.index + part.segment.length;
  }
  start = Math.min(boundary(a, start, 'start'), boundary(b, start, 'start'));
  // The common suffix can complete a word on just one side (“lit / relit”).
  const suffix = Math.max(boundary(a, left, 'end') - left, boundary(b, right, 'end') - right);
  function end(text: string, segments: Intl.Segments, limit: number) {
    const stop = Math.min(limit + suffix, start + 80);
    const line = text.slice(start, stop).indexOf('\n');
    const to = line > 0 ? start + line : boundary(segments, stop, 'end');
    return to < text.length && to > start && /[\uD800-\uDBFF]/.test(text[to - 1]) ? to + 1 : to;
  }
  return { start, local: end(local, a, left), disk: end(disk, b, right) };
}

function Versions({
  preview,
  keepLocal,
  choose,
  busy,
}: {
  preview: ExternalComparison;
  keepLocal: boolean;
  choose: (value: boolean) => void;
  busy: boolean;
}) {
  const versions = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const change = useMemo(() => firstChange(preview.local, preview.text, locale), [preview, locale]);
  function reveal() {
    for (const mark of versions.current?.querySelectorAll('mark') ?? []) {
      const area = mark.parentElement!;
      if (area.scrollTop === 0 && mark.offsetTop + mark.offsetHeight + 8 < area.clientHeight)
        continue;
      area.scrollTop = Math.max(0, mark.offsetTop - area.clientHeight / 3);
    }
  }
  useLayoutEffect(reveal, [change]);
  return (
    <>
      <div className="mirror-guide">
        <span>{t('Choisissez le texte à conserver.')}</span>
        {change ? (
          <button type="button" onClick={reveal}>
            <TextSearch size={14} aria-hidden="true" />
            {t('Première différence')}
          </button>
        ) : (
          <span>{t('Les deux textes sont identiques.')}</span>
        )}
      </div>
      <div
        className="mirror-versions"
        ref={versions}
        role="radiogroup"
        aria-label={t('Version à conserver')}
      >
        {[true, false].map((local) => {
          const label = local ? t('Dans ariane') : t('Fichier Markdown');
          const text = local ? preview.local : preview.text;
          const end = change && (local ? change.local : change.disk);
          return (
            <div key={String(local)} data-chosen={local === keepLocal}>
              <label>
                <input
                  type="radio"
                  name="mirror-version"
                  checked={local === keepLocal}
                  onChange={() => choose(local)}
                  disabled={busy}
                />
                {label}
              </label>
              <div className="mirror-text" tabIndex={0} role="region" aria-label={label}>
                {change && end !== null ? (
                  <>
                    {text.slice(0, change.start)}
                    <mark>{text.slice(change.start, end)}</mark>
                    {text.slice(end)}
                  </>
                ) : (
                  text
                )}
                {!text && <em>{t('Texte vide')}</em>}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function ExternalConflict({ doc, id, compact, onResolved }: Props) {
  useLocale();
  const [choice, setChoice] = useState<boolean>();
  const [preview, setPreview] = useState<ExternalComparison>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const attempt = useRef(0);
  const origin = useRef<HTMLButtonElement | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const review = useRef<HTMLDivElement>(null);
  const exiting = usePresenceExiting();
  const title = doc.project?.sections.find((s) => s.id === id)?.title || t('Sans titre');
  useLayoutEffect(
    () => () => {
      attempt.current++;
    },
    [],
  );
  useLayoutEffect(() => {
    if (choice !== undefined || !origin.current) return;
    if (origin.current.isConnected && !origin.current.closest('[inert], [hidden]'))
      origin.current.focus({ preventScroll: true });
    origin.current = null;
  }, [choice]);
  useLayoutEffect(() => {
    const panel = review.current;
    const dialog = panel?.closest('dialog');
    if (!dialog?.open || !panel || busy || (!failure && !preview)) return;
    // WebKit can leave the keyboard on the dialog when the action is disabled.
    // Keep an explicit move to a text or to Cancel while the read was pending.
    const active = document.activeElement;
    if (
      active !== document.body &&
      active !== dialog &&
      active !== dialog.querySelector('.dialog-head button') &&
      active !== panel.querySelector('.primary') &&
      !(failure && active === panel.querySelector('input:checked'))
    )
      return;
    panel
      .querySelector<HTMLElement>(failure ? '.primary' : 'input:checked')
      ?.focus({ preventScroll: true });
  }, [busy, failure, preview]);
  async function compare(keepLocal: boolean) {
    const token = ++attempt.current;
    origin.current = compact
      ? (host.current?.querySelector('button') ?? null)
      : (host.current?.closest('.path-menu')?.querySelector('.path-trigger') ?? null);
    setChoice(keepLocal);
    setPreview(undefined);
    setFailure('');
    try {
      const value = await doc.previewExternal(id);
      if (token === attempt.current) setPreview(value);
    } catch (error) {
      if (token === attempt.current) setFailure(localizeMessage(error));
    }
  }
  function cancel() {
    if (busy) return;
    attempt.current++;
    setChoice(undefined);
    setPreview(undefined);
    setFailure('');
  }
  async function resolve() {
    if (busy || failure || !preview || choice === undefined) return;
    setBusy(true);
    try {
      const result = await doc.resolveExternal(id, choice, preview);
      if (result) {
        setChoice(undefined);
        setPreview(undefined);
        onResolved(result.nextConflict);
      }
    } catch (error) {
      setFailure(localizeMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={compact ? 'mirror-entry' : 'mirror-conflict'} ref={host}>
      {compact ? (
        <button
          className="mirror-open"
          onClick={() => void compare(true)}
          title={title}
          aria-label={t('Comparer les versions de « {0} »', { 0: title })}
        >
          <span>{title}</span> <TextSearch size={16} aria-hidden="true" />
        </button>
      ) : (
        <>
          <strong>{title}</strong>
          <p>{t('Ce texte a été modifié ailleurs. Une copie sera conservée avant résolution.')}</p>
          <button onClick={() => void compare(false)}>{t('Lire la version externe')}</button>
          <button onClick={() => void compare(true)}>{t('Conserver mon texte')}</button>
        </>
      )}
      {choice !== undefined &&
        !exiting &&
        createPortal(
          <Dialog modal wide title={t('Comparer les textes')} onClose={cancel}>
            <div ref={review} className="mirror-review" aria-busy={busy || (!preview && !failure)}>
              <h3>{title}</h3>
              {preview && (
                <Versions preview={preview} keepLocal={choice} choose={setChoice} busy={busy} />
              )}
              {failure ? (
                <p className="error-text" role="alert">
                  {failure}
                </p>
              ) : preview ? (
                <p className="mirror-outcome" aria-live="polite">
                  {choice
                    ? t(
                        'Le texte d’ariane remplacera le fichier Markdown. La copie externe sera conservée dans « recuperation ».',
                      )
                    : t(
                        'Le fichier Markdown remplacera le texte d’ariane. Le texte actuel sera conservé dans « recuperation ».',
                      )}
                </p>
              ) : (
                <p role="status">{t('Lecture du fichier Markdown…')}</p>
              )}
              <div className="dialog-actions">
                <button disabled={busy} onClick={cancel}>
                  {t('Annuler')}
                </button>
                {failure ? (
                  <button className="primary" onClick={() => void compare(choice)}>
                    {t('Actualiser')}
                  </button>
                ) : (
                  <button
                    className="primary"
                    disabled={busy || !preview}
                    onClick={() => void resolve()}
                  >
                    {busy
                      ? t('Sauvegarde en cours…')
                      : t(choice ? 'Conserver mon texte' : 'Utiliser le fichier Markdown')}
                  </button>
                )}
              </div>
            </div>
          </Dialog>,
          document.body,
        )}
    </div>
  );
}
