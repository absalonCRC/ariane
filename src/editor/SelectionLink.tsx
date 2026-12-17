import { useMemo, useState, type ReactNode } from 'react';
import { isolateHistory } from '@codemirror/commands';
import type { EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { Check, X } from 'lucide-react';
import { t } from '../i18n';
import { prepareSelectionLink } from './formatMarkdown';
import { SelectionExtension } from './SelectionExtension';

export function SelectionLink({
  state,
  view,
  toolbar,
  onClose,
}: {
  state: EditorState;
  view: EditorView;
  toolbar: ReactNode;
  onClose: (restoreFocus?: boolean) => void;
}) {
  const link = useMemo(() => prepareSelectionLink(state), [state]);
  const [value, setValue] = useState(link.destination);
  const [stale, setStale] = useState(false);
  const { from, to } = state.selection.main;
  const valid = !!value.trim() && !/^[a-z]+:\/\/$|[\r\n]/iu.test(value.trim());
  return (
    <SelectionExtension
      view={view}
      from={from}
      to={to}
      title={t('Lien')}
      toolbar={toolbar}
      onClose={onClose}
    >
      <form
        className="selection-link"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid || view.composing) return;
          if (
            view.state.readOnly ||
            view.state.doc !== state.doc ||
            !view.state.selection.eq(state.selection)
          ) {
            setStale(true);
            return;
          }
          if (value.trim() !== link.destination) {
            view.dispatch({ ...link.commit(value), annotations: isolateHistory.of('full') });
          }
          onClose();
        }}
      >
        <input
          aria-label={t('Adresse du lien')}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://…"
          value={value}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setValue(event.target.value)}
        />
        <button type="button" aria-label={t('Annuler')} onClick={() => onClose()}>
          <X size={15} />
        </button>
        <button type="submit" disabled={!valid || stale} aria-label={t('Valider le lien')}>
          <Check size={16} />
        </button>
        {stale && (
          <span role="alert">{t('Le texte a changé. Replacez le curseur puis réessayez.')}</span>
        )}
      </form>
    </SelectionExtension>
  );
}
