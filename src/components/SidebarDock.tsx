import { t, useLocale } from '../i18n';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { SidebarDockLiquid } from './SidebarDockLiquid';
import { ThemeSwitcher } from './ThemeSwitcher';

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
  const attachActions = useCallback(
    (element: HTMLDivElement | null) => {
      actions.current = element;
      onActionsHost?.(element);
    },
    [onActionsHost],
  );
  const [peek, setPeek] = useState(false);
  const [liquidTarget, setLiquidTarget] = useState<number | null>(null);
  const opening = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const release = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const clearRelease = () => {
    if (release.current !== null) clearTimeout(release.current);
    release.current = null;
  };
  const collapse = () => {
    clearOpening();
    clearClosing();
    clearRelease();
    setLiquidTarget(null);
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
      clearRelease();
    },
    [],
  );
  useLayoutEffect(() => {
    clearOpening();
    clearClosing();
    clearRelease();
    setLiquidTarget(null);
    setPeek(false);
    if (!expanded && actions.current?.contains(document.activeElement))
      dock.current?.querySelector<HTMLButtonElement>('.theme-switcher')?.focus();
  }, [expanded, busy, themeOnly]);
  return (
    <nav
      ref={dock}
      className="binder-footer"
      data-expanded={visible}
      data-sidebar-open={expanded}
      aria-label={t(themeOnly ? 'Thème' : 'Accès du projet')}
      inert={busy}
      onPointerEnter={clearClosing}
      onPointerOver={(event) => {
        if (!visible || expanded || busy || event.pointerType === 'touch') return;
        const button = event.target instanceof Element && event.target.closest('button');
        const angle =
          button && actions.current?.contains(button)
            ? Number.parseFloat(getComputedStyle(button).getPropertyValue('--shortcut-angle'))
            : NaN;
        if (Number.isFinite(angle)) {
          clearRelease();
          setLiquidTarget((angle * Math.PI) / 180);
        } else if (liquidTarget !== null && release.current === null) {
          // Keep the drop extended across the gaps between shortcuts.
          release.current = setTimeout(() => {
            release.current = null;
            setLiquidTarget(null);
          }, 130);
        }
      }}
      onPointerLeave={() => {
        clearRelease();
        setLiquidTarget(null);
        leave();
      }}
      onFocusCapture={(event) => {
        clearClosing();
        if (
          !themeOnly &&
          !expanded &&
          !busy &&
          !event.currentTarget.contains(event.relatedTarget) &&
          event.target.matches(':focus-visible')
        ) {
          clearOpening();
          setPeek(true);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) leave();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !expanded && visible) {
          event.preventDefault();
          event.stopPropagation();
          collapse();
        }
      }}
    >
      <div className="binder-footer-actions">
        {!themeOnly && !expanded && <SidebarDockLiquid target={liquidTarget} />}
        {onToggleTheme && (
          <span
            className="binder-footer-theme"
            onPointerEnter={(event) => {
              if (themeOnly || expanded || busy || event.pointerType === 'touch') return;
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
