import { t, useLocale } from '../i18n';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ThemeSwitcher } from './ThemeSwitcher';
import { navigationTarget } from './buttonNavigation';

export function SidebarDock({
  expanded: sidebarOpen,
  themeOnly = false,
  dark,
  onToggleTheme,
  busy = false,
  onActionsHost,
  children,
}: {
  expanded: boolean;
  themeOnly?: boolean;
  dark: boolean;
  onToggleTheme?: () => void;
  busy?: boolean;
  onActionsHost?: (element: HTMLDivElement | null) => void;
  children?: ReactNode;
}) {
  useLocale();
  const dock = useRef<HTMLElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<HTMLButtonElement | null>(null);
  const attachActions = useCallback(
    (element: HTMLDivElement | null) => {
      actions.current = element;
      onActionsHost?.(element);
    },
    [onActionsHost],
  );
  const [peek, setPeek] = useState(false);
  const opening = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expanded = sidebarOpen && !themeOnly;
  const visible = !themeOnly && (expanded || peek);
  const clearOpening = () => {
    if (opening.current !== null) clearTimeout(opening.current);
    opening.current = null;
  };
  const clearClosing = () => {
    if (closing.current !== null) clearTimeout(closing.current);
    closing.current = null;
  };
  const collapse = () => {
    clearOpening();
    clearClosing();
    setPeek(false);
    if (actions.current?.contains(document.activeElement))
      dock.current
        ?.querySelector<HTMLButtonElement>('.theme-switcher')
        ?.focus({ preventScroll: true });
  };
  const leave = () => {
    clearOpening();
    clearClosing();
    if (
      themeOnly ||
      expanded ||
      (dock.current?.contains(document.activeElement) &&
        document.activeElement?.matches(':focus-visible'))
    )
      return;
    closing.current = setTimeout(collapse, 150);
  };
  useEffect(
    () => () => {
      clearOpening();
      clearClosing();
    },
    [],
  );
  useLayoutEffect(() => {
    clearOpening();
    clearClosing();
    setPeek(false);
    if (!expanded && actions.current?.contains(document.activeElement))
      dock.current?.querySelector<HTMLButtonElement>('.theme-switcher')?.focus();
  }, [expanded, busy, themeOnly]);
  useLayoutEffect(() => {
    // A second arrow after Escape must wait until the shortcuts are no longer inert.
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (visible && !busy && target && dock.current?.contains(document.activeElement))
      target.focus({ preventScroll: true });
  }, [visible, busy]);
  return (
    <nav
      ref={dock}
      className="binder-footer"
      data-expanded={visible}
      data-sidebar-open={expanded}
      aria-label={t(themeOnly ? 'Thème' : 'Accès du projet')}
      inert={busy}
      onPointerEnter={clearClosing}
      onPointerLeave={leave}
      onFocusCapture={(event) => {
        clearClosing();
        if (themeOnly || expanded || busy || !event.target.matches(':focus-visible')) return;
        if (!event.currentTarget.contains(event.relatedTarget)) {
          clearOpening();
          setPeek(true);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) leave();
      }}
      onKeyDown={(event) => {
        if (
          themeOnly ||
          busy ||
          event.defaultPrevented ||
          event.nativeEvent.isComposing ||
          event.nativeEvent.keyCode === 229
        )
          return;
        const target = expanded
          ? navigationTarget(event)
          : navigationTarget(
              event,
              actions.current && getComputedStyle(actions.current).position === 'absolute' ? -1 : 1,
              'button:enabled:not(.binder-footer-trash)',
            );
        if (target) {
          if (visible || target === event.target) target.focus({ preventScroll: true });
          else {
            clearOpening();
            clearClosing();
            pendingFocus.current = target;
            setPeek(true);
          }
        }
        if (event.key === 'Escape' && !expanded && visible) {
          event.preventDefault();
          event.stopPropagation();
          collapse();
        }
      }}
    >
      <div className="binder-footer-actions">
        {onToggleTheme && (
          <span
            className="binder-footer-theme"
            onPointerDown={clearOpening}
            onPointerEnter={(event) => {
              if (themeOnly || visible || busy || event.buttons || event.pointerType === 'touch')
                return;
              clearOpening();
              clearClosing();
              opening.current = setTimeout(() => {
                opening.current = null;
                setPeek(true);
              }, 500);
            }}
          >
            <ThemeSwitcher dark={dark} onChange={onToggleTheme} />
          </span>
        )}
        {!themeOnly && (
          <div
            ref={attachActions}
            className="binder-footer-project"
            inert={!visible}
            aria-hidden={!visible || undefined}
            onClickCapture={() => {
              if (!expanded) collapse();
            }}
          >
            {children}
          </div>
        )}
      </div>
    </nav>
  );
}
