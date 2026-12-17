import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { EditorView } from '@codemirror/view';
import { placeSelectionPopover } from '../components/selectionPopover';
import { usePresenceExiting } from '../components/Presence';
import { selectionAnchor } from './selectionAnchor';
import { documentScroller } from './scrolling';

export function SelectionExtension({
  view,
  from,
  to,
  title,
  toolbar,
  onClose,
  children,
}: {
  view: EditorView;
  from: number;
  to: number;
  title: string;
  toolbar?: ReactNode;
  onClose: (restoreFocus?: boolean) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const exiting = usePresenceExiting();
  const focused = useRef(false);
  const close = useRef(onClose);
  close.current = onClose;
  const doc = view.dom.ownerDocument;
  useLayoutEffect(() => {
    if (exiting) {
      focused.current = false;
      return;
    }
    const form = ref.current!;
    const window = doc.defaultView!;
    const scroller = documentScroller(view);
    let alive = true;
    const fitInput = () => {
      const field = form.querySelector<HTMLTextAreaElement>('.writing-trial-input textarea');
      if (!field) return;
      field.style.height = 'auto';
      field.style.height = (field.scrollHeight + field.offsetHeight - field.clientHeight) + 'px';
    };
    fitInput();
    form.addEventListener('input', fitInput);
    const measure = () => {
      view.requestMeasure({
        key: form,
        read: () => (alive && to <= view.state.doc.length ? selectionAnchor(view, from, to) : null),
        write: (anchor) => {
          if (!alive) return;
          if (!anchor) {
            if (focused.current) close.current(false);
            return;
          }
          placeSelectionPopover(form, anchor);
          form.style.visibility = 'visible';
          if (!focused.current) {
            focused.current = true;
            form
              .querySelector<HTMLElement>('[data-initial-focus], input, textarea')
              ?.focus({ preventScroll: true });
          }
        },
      });
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(form);
    observer?.observe(view.contentDOM);
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !form.contains(event.target)) close.current(false);
    };
    doc.addEventListener('pointerdown', dismiss, true);
    scroller.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    measure();
    return () => {
      alive = false;
      observer?.disconnect();
      form.removeEventListener('input', fitInput);
      doc.removeEventListener('pointerdown', dismiss, true);
      scroller.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [doc, view, from, to, exiting]);

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={title}
      inert={exiting}
      data-phase={exiting ? 'exit' : 'open'}
      aria-hidden={exiting || undefined}
      className="selection-toolbar selection-extension"
      style={{ visibility: 'hidden' }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      {toolbar}
      <div className="selection-extension-content">{children}</div>
    </div>,
    doc.body,
  );
}
