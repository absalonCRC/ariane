import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { EditorView } from '@codemirror/view';
import type { Annotation } from '../contracts/annotations';
import { localizeMessage, t } from '../i18n';
import type { AnnotationTarget } from '../project/annotations';
import type { InlineAnnotationTools } from '../project/useInlineAnnotations';
import { SelectionExtension } from './SelectionExtension';
import { usePresenceExiting } from '../components/Presence';

export function InlineAnnotationPanel({
  view,
  from,
  to,
  target,
  list,
  tools,
  toolbar,
  onClose,
}: {
  view: EditorView;
  from: number;
  to: number;
  target: AnnotationTarget;
  list: boolean;
  tools: InlineAnnotationTools;
  toolbar?: ReactNode;
  onClose: (restoreFocus?: boolean) => void;
}) {
  const [editing, setEditing] = useState(!list);
  const [previous, setPrevious] = useState<Annotation>();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(true);
  const exiting = usePresenceExiting();
  useLayoutEffect(() => {
    active.current = !exiting;
    return () => {
      active.current = false;
    };
  }, [exiting]);
  const rows = tools.entries.filter(
    (entry) =>
      entry.section === target.section &&
      entry.from === target.from &&
      entry.to === target.to &&
      entry.text === target.text,
  );
  const begin = (annotation?: Annotation) => {
    setPrevious(annotation);
    setNote(annotation?.note ?? '');
    setEditing(true);
  };
  return (
    <SelectionExtension
      view={view}
      from={from}
      to={to}
      title={t(editing ? 'Annotation' : 'Annotations')}
      toolbar={toolbar}
      onClose={onClose}
    >
      <div className="selection-extension-heading">
        <span>{t(editing ? 'Annotation' : 'Annotations')}</span>
        <button type="button" aria-label={t('Fermer')} onClick={() => onClose()}>
          <X size={15} />
        </button>
      </div>
      {editing ? (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !note.trim()) return;
            setBusy(true);
            setError('');
            try {
              await tools.save(target, note, previous);
              if (active.current) onClose();
            } catch (error) {
              setError(localizeMessage(String(error)));
            } finally {
              setBusy(false);
            }
          }}
        >
          <textarea
            autoFocus={list}
            readOnly={busy}
            onKeyDown={(event) => {
              if (
                event.nativeEvent.isComposing ||
                event.key !== 'Enter' ||
                !(event.metaKey || event.ctrlKey)
              )
                return;
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.form?.requestSubmit();
            }}
            aria-label={t('À vérifier ou à faire')}
            placeholder={t('À vérifier ou à faire')}
            value={note}
            maxLength={20000}
            rows={2}
            onChange={(event) => setNote(event.target.value)}
          />
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={busy || !note.trim()} className="selection-passage-add">
            {t(previous ? 'Enregistrer' : 'Ajouter l’annotation')}
          </button>
        </form>
      ) : (
        <>
          <ul className="selection-passage-list">
            {rows.map(({ annotation }) => (
              <li key={annotation.id}>
                <button type="button" onClick={() => begin(annotation)}>
                  {annotation.note || annotation.quote}
                </button>
              </li>
            ))}
          </ul>
          <button
            data-initial-focus
            type="button"
            className="selection-passage-add"
            onClick={() => begin()}
          >
            {t('Ajouter l’annotation')}
          </button>
        </>
      )}
      {tools.openMargin && (
        <button
          type="button"
          className="selection-passage-add"
          onClick={() => {
            onClose(false);
            tools.openMargin?.();
          }}
        >
          {t('Annotations du manuscrit')}
        </button>
      )}
    </SelectionExtension>
  );
}
