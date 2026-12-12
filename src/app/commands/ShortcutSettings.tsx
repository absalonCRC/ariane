import { RotateCcw, X } from 'lucide-react';
import { useId, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { t, localizeMessage, useLocale } from '../../i18n';
import { shortcutLabel } from '../../i18n/shortcut';
import {
  availableCommands,
  useShortcuts,
  effectiveBindings,
  shortcutFromEvent,
  setShortcut,
  resetShortcuts,
  beginShortcutRecording,
  endShortcutRecording,
} from './shortcuts';
export function ShortcutSettings({
  onError,
  scope,
}: {
  onError: (e: unknown) => void;
  scope?: 'global';
}) {
  useEffect(
    () => () => {
      void endShortcutRecording().catch(onError);
    },
    [],
  );
  useLocale();
  const overrides = useShortcuts(),
    bindings = effectiveBindings(overrides),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const descriptionId = useId();
  const errorId = useId();
  const [failedId, setFailedId] = useState<string>();
  const section = useRef<HTMLElement>(null);
  const moving = useRef<{ id: string; control: HTMLElement } | null>(null);
  useLayoutEffect(() => {
    const previous = moving.current;
    if (!previous || previous.control.isConnected) return;
    moving.current = null;
    if (document.activeElement !== document.body) return;
    const field = section.current?.querySelector<HTMLInputElement>(
      `[data-command="${previous.id}"] input`,
    );
    const closed = field?.closest('details:not([open])');
    (closed?.querySelector('summary') ?? field)?.focus();
  }, [overrides]);
  const run = async (action: () => Promise<void>, id?: string) => {
    setFailedId(id);
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      moving.current = null;
      setError(localizeMessage(e));
    } finally {
      setBusy(false);
    }
  };
  function change(id: string, value: string | null, control: HTMLElement) {
    if (!scope && !!bindings[id] !== !!value) moving.current = { id, control };
    void run(() => setShortcut(id, value), id);
  }
  const commands = availableCommands.filter((c) => !scope || c.scope === scope);
  const unassigned = commands.filter((c) => !bindings[c.id]);
  function row(c: (typeof availableCommands)[number]) {
    const binding = bindings[c.id];
    const invalid = !!error && failedId === c.id;
    return (
      <div key={c.id} data-command={c.id}>
        <label>
          {t(c.label)}
          <input
            readOnly
            aria-label={t('Raccourci : {0}', { 0: t(c.label) })}
            aria-describedby={invalid ? errorId : descriptionId}
            aria-invalid={invalid || undefined}
            value={binding ? shortcutLabel(binding) : t('Non attribué')}
            data-assigned={!!binding}
            onFocus={() => {
              void beginShortcutRecording().catch((e) => {
                setFailedId(c.id);
                setError(localizeMessage(e));
              });
            }}
            onBlur={() => void endShortcutRecording().catch(onError)}
            onKeyDown={(e) => {
              if (busy) return;
              if (e.key === 'Tab' || e.key === 'Escape') return;
              if (e.nativeEvent.isComposing) return;
              e.preventDefault();
              e.stopPropagation();
              const value = shortcutFromEvent(e);
              if (value) change(c.id, value, e.currentTarget);
            }}
          />
        </label>
        {binding && (
          <button
            className="icon-button"
            aria-label={t('Retirer le raccourci de {0}', { 0: t(c.label) })}
            disabled={busy}
            onClick={(event) => {
              event.currentTarget.focus();
              change(c.id, null, event.currentTarget);
            }}
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
        {invalid && (
          <p className="error-text" id={errorId} role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
  return (
    <section className="shortcut-settings" ref={section}>
      <h2>{t('Raccourcis')}</h2>
      <p className="settings-description" id={descriptionId}>
        {t('Sélectionnez un raccourci puis appuyez sur la combinaison souhaitée.')}
      </p>
      {error && !failedId && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      {(scope ? commands : commands.filter((c) => bindings[c.id])).map(row)}
      {!scope && unassigned.length > 0 && (
        <details className="unassigned-shortcuts">
          <summary>{t('Commandes sans raccourci ({0})', { 0: unassigned.length })}</summary>
          <div className="shortcut-list">{unassigned.map(row)}</div>
        </details>
      )}
      <button
        disabled={busy}
        onClick={() =>
          void run(
            scope === 'global'
              ? () => setShortcut('capture-open', 'Mod+Shift+Space')
              : resetShortcuts,
          )
        }
      >
        <RotateCcw size={15} aria-hidden="true" />
        {t('Rétablir les raccourcis par défaut')}
      </button>
    </section>
  );
}
