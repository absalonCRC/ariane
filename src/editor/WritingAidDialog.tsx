import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { usePresenceExiting } from '../components/Presence';
import type { Text } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { Check, Trash2, X } from 'lucide-react';
import { Dialog } from '../components/Dialog';
import { t } from '../i18n';
import { blankMarker, formulationColors, writingAidLimit } from '../project/writingAids';
import type { Span } from './composite';
import { SelectionExtension } from './SelectionExtension';
import {
  adoptWritingTrial,
  changeAid,
  editorAids,
  reattachAid,
  showWritingTrial,
  writeWithAid,
  type EditorAid,
} from './writingAids';

export type WritingAidCommand = 'blank-insert' | 'blank-fill' | 'trial-start' | 'writing-aids';

export type Capture = { doc: Text; from: number; to: number; section: string; quote: string };
type AidKey = { section: string; id: string };
export type WritingAidPanel =
  | { kind: 'insert' | 'fill'; capture: Capture }
  | { kind: 'trials'; capture: Capture }
  | { kind: 'list'; capture: Capture | null }
  | { kind: 'aid'; key: AidKey; capture: Capture | null };

export function captureRange(
  view: EditorView,
  spans: Span[],
  from: number,
  to: number,
): Capture | null {
  const span = [...spans].reverse().find((span) => span.from <= from && span.to >= to);
  const quote = view.state.sliceDoc(from, to);
  return span ? { doc: view.state.doc, from, to, section: span.id, quote } : null;
}
function atSelection(view: EditorView, spans: Span[]): Capture | null {
  const { from, to } = view.state.selection.main;
  return captureRange(view, spans, from, to);
}

function selectedBlank(view: EditorView, spans: Span[]): Capture | null {
  const capture = atSelection(view, spans);
  if (!capture) return null;
  if (capture.quote === blankMarker) return capture;
  if (capture.from !== capture.to) return null;
  const pos = capture.from;
  const span = spans.find((span) => span.id === capture.section)!;
  for (let from = Math.max(span.from, pos - blankMarker.length); from <= pos; from++) {
    const to = from + blankMarker.length;
    if (to <= span.to && view.state.sliceDoc(from, to) === blankMarker) {
      return { ...capture, from, to, quote: blankMarker };
    }
  }
  return null;
}

function canTry(capture: Capture | null): capture is Capture {
  return (
    !!capture?.quote.trim() &&
    !/\n[ \t]*\n/.test(capture.quote) &&
    capture.quote.length <= writingAidLimit
  );
}

export function openWritingAid(
  view: EditorView,
  spans: Span[],
  command: WritingAidCommand,
): WritingAidPanel | null {
  if (view.state.readOnly || view.composing) return null;
  const captured = atSelection(view, spans);
  if (command === 'writing-aids') return { kind: 'list', capture: captured };
  if (!captured) return null;
  if (command === 'blank-insert') {
    const head = view.state.selection.main.head;
    const span = [...spans].reverse().find((span) => span.from <= head && span.to >= head);
    if (!span) return null;
    return {
      kind: 'insert',
      capture: { ...captured, section: span.id, from: head, to: head, quote: '' },
    };
  }
  if (command === 'blank-fill') {
    const capture = selectedBlank(view, spans);
    return capture ? { kind: 'fill', capture } : null;
  }
  if (trialsAt(view, captured).some((aid) => aid.value.trim()))
    return { kind: 'trials', capture: captured };
  if (!canTry(captured)) return null;
  return newTrial(view, captured);
}

function trialsAt(view: EditorView, captured: Capture) {
  return editorAids(view.state).filter(
    (aid) =>
      aid.kind === 'trial' &&
      aid.section === captured.section &&
      aid.from === captured.from &&
      aid.quote === captured.quote,
  );
}

function newTrial(view: EditorView, captured: Capture): WritingAidPanel {
  const draft = trialsAt(view, captured).find((aid) => !aid.value.trim());
  if (draft) return { kind: 'aid', key: draft, capture: captured };
  const aid: EditorAid = {
    id: crypto.randomUUID(),
    kind: 'trial',
    from: captured.from,
    section: captured.section,
    quote: captured.quote,
    value: '',
  };
  changeAid(view, aid);
  return { kind: 'aid', key: aid, capture: captured };
}

export function WritingAidDialog({
  panel,
  editor,
  spans,
  onSelect,
  onClose,
  onError,
  reveal,
  toolbar,
}: {
  panel: WritingAidPanel;
  editor: RefObject<EditorView | null>;
  spans: Span[];
  onSelect: (panel: WritingAidPanel) => void;
  onClose: (restoreFocus?: boolean) => void;
  onError: (message: string) => void;
  reveal: (aid: EditorAid) => void;
  toolbar?: ReactNode;
}) {
  const [alternative, setAlternative] = useState(true);
  const [value, setValue] = useState('');
  const exiting = usePresenceExiting();
  const view = editor.current;
  const entries = view ? editorAids(view.state) : [];
  const aid =
    panel.kind === 'aid'
      ? entries.find((entry) => entry.id === panel.key.id && entry.section === panel.key.section)
      : undefined;
  const attached = aid?.from != null;
  const isTrial = aid?.kind === 'trial';
  const preview = attached && isTrial;
  const aidId = aid?.id,
    sectionId = aid?.section;
  useEffect(() => {
    if (exiting || !view || !preview || !aid) return;
    showWritingTrial(view, aid, alternative);
    return () => {
      if (editor.current === view) showWritingTrial(view, null);
    };
  }, [view, preview, aidId, sectionId, alternative, editor, exiting]);

  const capture = panel.capture;
  const blankPosition =
    panel.kind === 'fill' ? capture?.from : aid?.kind === 'blank' ? aid.from : null;
  const blankAid = entries.find(
    (entry) => blankPosition != null && entry.kind === 'blank' && entry.from === blankPosition,
  );
  const current = (target: Capture | null) =>
    !!target && view && !view.state.readOnly && !view.composing && view.state.doc === target.doc;
  const stale = () => {
    onError(t('Le texte a changé. Replacez le curseur puis réessayez.'));
    onClose();
  };
  const finishBlank = () => {
    if (!view || view.state.readOnly || view.composing || !value.trim()) return;
    const from =
      panel.kind === 'fill' && current(capture)
        ? capture?.from
        : panel.kind === 'aid' && aid?.kind === 'blank'
          ? aid.from
          : null;
    if (from == null || view.state.sliceDoc(from, from + blankMarker.length) !== blankMarker) {
      stale();
      return;
    }
    if (writeWithAid(view, from, from + blankMarker.length, value, blankAid, true)) onClose();
  };
  if (panel.kind === 'trials' && view) {
    const target = panel.capture;
    const options = trialsAt(view, target).filter((entry) => entry.value.trim());
    const colors = formulationColors([target.quote, ...options.map((entry) => entry.value)]);
    return (
      <SelectionExtension
        view={view}
        from={target.from}
        to={target.to}
        title={t('Reformulations')}
        toolbar={toolbar}
        onClose={onClose}
      >
        <div className="selection-extension-heading">
          <span>{t('Reformulations')}</span>
          <button type="button" aria-label={t('Fermer')} onClick={() => onClose()}>
            <X size={15} />
          </button>
        </div>
        <ul className="selection-passage-list">
          {options.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                style={{ color: colors.get(entry.value) }}
                onClick={() => onSelect({ kind: 'aid', key: entry, capture: target })}
              >
                {entry.value}
              </button>
            </li>
          ))}
        </ul>
        <button
          data-initial-focus
          type="button"
          className="selection-passage-add"
          onClick={() => (current(target) ? onSelect(newTrial(view, target)) : stale())}
        >
          {t('Nouvelle formulation')}
        </button>
      </SelectionExtension>
    );
  }
  if (panel.kind === 'list') {
    return (
      <Dialog title={t('Repères d’écriture')} modal onClose={onClose}>
        {entries.length ? (
          <ul className="writing-aid-list">
            {entries.map((entry) => (
              <li key={entry.section + ':' + entry.id}>
                <button
                  className="soft"
                  type="button"
                  onClick={() => {
                    reveal(entry);
                    onSelect({ kind: 'aid', key: entry, capture });
                  }}
                >
                  {entry.kind === 'trial' ? t('Essai de formulation') : t('Blanc à compléter')}
                  <span>
                    {spans.find((span) => span.id === entry.section)?.title} · {entry.quote}
                  </span>
                  {entry.from == null && <span>{t('Passage à rattacher')}</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('Aucun repère dans le texte ouvert.')}</p>
        )}
      </Dialog>
    );
  }
  if (panel.kind === 'insert') {
    return (
      <Dialog title={t('Laisser un blanc')} modal onClose={onClose}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!view || !capture || !current(capture)) return stale();
            const marker: EditorAid = {
              section: capture.section,
              from: capture.from,
              id: crypto.randomUUID(),
              kind: 'blank',
              quote: blankMarker,
              value,
            };
            if (writeWithAid(view, capture.from, capture.to, blankMarker, marker)) onClose();
          }}
        >
          <label className="writing-aid-field">
            {t('Indice privé (facultatif)')}
            <input
              maxLength={writingAidLimit}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
          <div className="dialog-actions">
            <button className="primary">{t('Insérer le blanc')}</button>
          </div>
        </form>
      </Dialog>
    );
  }
  if (panel.kind === 'aid' && aid && !attached) {
    const target = aid.kind === 'blank' ? capture?.quote === blankMarker : canTry(capture);
    return (
      <Dialog title={t('Passage à rattacher')} modal onClose={onClose}>
        <p className="writing-aid-quote">{aid.quote}</p>
        <label className="writing-aid-field">
          {aid.kind === 'blank' ? t('Indice privé (facultatif)') : t('Autre formulation')}
          <input value={aid.value} readOnly />
        </label>
        <div className="dialog-actions">
          <button
            className="soft"
            type="button"
            onClick={() => {
              if (view && !view.state.readOnly) changeAid(view, aid, true, true);
              onClose();
            }}
          >
            {t('Retirer le repère')}
          </button>
          <button
            className="primary"
            disabled={!target}
            type="button"
            onClick={() => {
              if (!view || !capture || !current(capture)) return stale();
              if (
                entries.some(
                  (entry) =>
                    entry.section === capture.section &&
                    entry.kind === aid.kind &&
                    aid.kind === 'blank' &&
                    entry.from === capture.from &&
                    entry.quote === capture.quote,
                )
              )
                return onError(t('Ce passage possède déjà un repère de ce type.'));
              reattachAid(view, aid, {
                ...aid,
                section: capture.section,
                from: capture.from,
                quote: capture.quote,
                id: aid.section === capture.section ? aid.id : crypto.randomUUID(),
              });
              onClose();
            }}
          >
            {t('Rattacher à la sélection')}
          </button>
        </div>
      </Dialog>
    );
  }
  if (view && isTrial && aid.from !== null) {
    const field = {
      'aria-label': t('Autre formulation'),
      placeholder: t('Autre formulation'),
      value: aid.value,
      maxLength: writingAidLimit,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        if (view.state.readOnly) return;
        changeAid(view, { ...aid, value: event.target.value });
        setAlternative(true);
      },
    };
    return (
      <SelectionExtension
        view={view}
        from={aid.from}
        to={aid.from + aid.quote.length}
        title={t('Essai de formulation')}
        toolbar={toolbar}
        onClose={onClose}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!aid.value.trim() || aid.value === aid.quote || view.composing) return;
            if (
              view.state.readOnly ||
              aid.from === null ||
              view.state.sliceDoc(aid.from, aid.from + aid.quote.length) !== aid.quote
            )
              return stale();
            if (adoptWritingTrial(view, aid)) onClose();
            else stale();
          }}
        >
          <div className="writing-trial-heading">
            <span>{t('Essai de formulation')}</span>
            <div
              className="writing-trial-switch"
              role="group"
              aria-label={t('Formulation affichée')}
            >
              <button
                type="button"
                aria-pressed={!alternative}
                onClick={() => setAlternative(false)}
              >
                {t('Original')}
              </button>
              <button type="button" aria-pressed={alternative} onClick={() => setAlternative(true)}>
                {t('Essai')}
              </button>
            </div>
            <button type="button" aria-label={t('Fermer')} data-tooltip={t('Fermer et conserver l’essai')} onClick={() => onClose()}>
              <X size={15} aria-hidden="true" />
            </button>
          </div>
          <div className="writing-trial-input">
            <textarea
              {...field}
              rows={1}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button
              type="button"
              aria-label={t('Garder l’original')}
              data-tooltip={t('Écarter cet essai et garder l’original')}
              onClick={() => {
                if (!view.state.readOnly) changeAid(view, aid, true, true);
                onClose();
              }}
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
            <button
              type="submit"
              aria-label={t('Adopter l’essai')}
              data-tooltip={t('Adopter l’essai')}
              disabled={!aid.value.trim() || aid.value === aid.quote}
            >
              <Check size={16} aria-hidden="true" />
            </button>
          </div>
        </form>
      </SelectionExtension>
    );
  }
  return (
    <Dialog title={t('Compléter le blanc')} modal onClose={onClose}>
      {blankAid?.value && <p className="writing-aid-quote">{blankAid.value}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          finishBlank();
        }}
      >
        <label className="writing-aid-field">
          {t('Texte du blanc')}
          <input value={value} onChange={(event) => setValue(event.target.value)} />
        </label>
        <div className="dialog-actions">
          <button className="primary" disabled={!value.trim()}>
            {t('Remplacer le blanc')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
