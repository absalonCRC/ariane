import { t, useLocale } from '../i18n';
import { useLayoutEffect, useRef, useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { usePresenceExiting } from './Presence';
interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  modal?: boolean;
}
export function Dialog({ title, onClose, children, wide, modal }: Props) {
  useLocale();
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const exiting = usePresenceExiting();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useLayoutEffect(() => {
    const d = ref.current!;
    if (exiting) {
      // Presence keeps the last frame visible after close() has released the modal and focus.
      d.setAttribute('open', '');
      return () => d.removeAttribute('open');
    }
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (modal) d.showModal();
    else d.show();
    const initial = d.querySelector<HTMLElement>(
      'input:not([type="checkbox"]):not([type="radio"]), textarea, select',
    );
    initial?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        !d.open ||
        d.closest('[data-phase="exit"]')
      )
        return;
      const dialogs = [...document.querySelectorAll('dialog[open]')].filter(
        (dialog) => !dialog.closest('[data-phase="exit"]'),
      );
      if (dialogs[dialogs.length - 1] !== d) return;
      event.preventDefault();
      event.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('keydown', escape, true);
      if (d.open) d.close();
      if (previous?.isConnected && previous !== document.body)
        previous.focus({ preventScroll: true });
      else document.querySelector<HTMLElement>('.cm-content')?.focus({ preventScroll: true });
    };
  }, [modal, exiting]);
  return (
    <dialog
      aria-modal={(modal && !exiting) || undefined}
      aria-hidden={exiting || undefined}
      inert={exiting}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        closeRef.current();
      }}
      ref={ref}
      className={wide ? 'dialog wide' : 'dialog'}
    >
      <div className="dialog-head">
        <h2 id={titleId}>{title}</h2>
        <button className="icon-button" aria-label={t('Fermer')} onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <div className="state-content">{children}</div>
    </dialog>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  useLocale();
  return <p className="empty-state">{children}</p>;
}
