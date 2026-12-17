import { menuHighlight } from '../../components/controlHighlight';
import { projectMenuIcons } from '../commands/icons';
import { ariaShortcut } from '../../i18n/shortcut';
import type { Command } from '../Palette';
import { useRef, type Dispatch, type SetStateAction } from 'react';
import { t } from '../../i18n';
import { Focus, Minimize2, MoreHorizontal } from 'lucide-react';
import { useChromeMenu } from '../../components/useChromeMenu';

interface Props {
  libraryBusy: boolean;
  historyMode: boolean;
  pageMode?: boolean;
  immersiveFocus: boolean | undefined;
  onToggleFocus: () => void;
  menu: boolean;
  setMenu: Dispatch<SetStateAction<boolean>>;
  commands: Command[];
}
export function WorkspaceHeader({
  libraryBusy,
  historyMode,
  pageMode,
  immersiveFocus,
  onToggleFocus,
  menu,
  setMenu,
  commands,
}: Props) {
  const focusCommand = commands.find((command) => command.id === 'focus');
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const disclosure = useChromeMenu(menuTrigger, menu, setMenu);
  function closeMenu() {
    menuTrigger.current?.focus({ preventScroll: true });
    setMenu(false);
  }
  return (
    <header className="app-header" inert={libraryBusy}>
      <div className="header-right">
        <div className="menu-control" data-open={menu} {...disclosure}>
          <button
            ref={menuTrigger}
            className="icon-button menu-trigger"
            aria-label={t('Menu du projet')}
            aria-expanded={menu}
            aria-controls="project-menu"
            onClick={() => setMenu((v) => !v)}
          >
            <MoreHorizontal size={19} />
          </button>
          <nav
            id="project-menu"
            {...menuHighlight}
            className="project-menu floating"
            aria-label={t('Menu du projet')}
            aria-hidden={!menu}
            inert={!menu}
          >
            {commands.map((c) => {
              const Icon = projectMenuIcons.get(c.id);
              return (
                Icon && (
                  <button
                    key={c.id}
                    onClick={() => {
                      closeMenu();
                      c.action();
                    }}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {c.label}
                    {c.shortcut && <kbd aria-hidden="true">{c.detail}</kbd>}
                  </button>
                )
              );
            })}
          </nav>
        </div>
        {!historyMode && !pageMode && (
          <button
            className="focus-mode-trigger"
            aria-label={immersiveFocus ? t('Quitter le mode focus') : t('Activer le mode focus')}
            aria-pressed={!!immersiveFocus}
            aria-keyshortcuts={ariaShortcut(focusCommand?.shortcut)}
            onClick={onToggleFocus}
          >
            {immersiveFocus ? (
              <Minimize2 size={16} aria-hidden="true" />
            ) : (
              <Focus size={16} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
    </header>
  );
}
