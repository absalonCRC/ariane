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
    if (previous?.matches('button, [role="button"]')) {
      const box = previous.getBoundingClientRect();
      // Use untransformed dialog dimensions even on its first animated frame.
      const x = box.left + box.width / 2 - d.offsetLeft;
      const y = box.top + box.height / 2 - d.offsetTop;
      d.style.transformOrigin = Math.max(0, Math.min(d.offsetWidth, x)) + 'px ' +
        Math.max(0, Math.min(d.offsetHeight, y)) + 'px';
    }
    // Respect explicit autofocus and skip unavailable inputs, including fields
    // inside a collapsed disclosure. Native dialog focus is the fallback.
    const candidates = d.querySelectorAll<HTMLElement>(
      'input:not([type="checkbox"], [type="radio"], [type="hidden"]), textarea, select',
    );
    if (!d.querySelector('[autofocus]:focus')) {
      for (const field of candidates) {
        if (
          field.matches(':disabled') ||
          field.closest('[hidden], [inert], [aria-hidden="true"], details:not([open])')
        )
          continue;
        field.focus({ preventScroll: true });
        if (document.activeElement === field) break;
      }
    }
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.isComposing ||
        event.defaultPrevented ||
        !d.open ||
        d.closest('[data-phase="exit"], [inert], [hidden]')
      )
        return;
      const dialogs = [...document.querySelectorAll('dialog[open]')].filter(
        (dialog) => !dialog.closest('[data-phase="exit"], [inert], [hidden]'),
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
      if (
        previous?.isConnected &&
        previous !== document.body &&
        !previous.closest('[inert], [hidden], [aria-hidden="true"]') &&
        !previous.matches(':disabled')
      )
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
