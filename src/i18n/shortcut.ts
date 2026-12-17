import { t } from './index';

const apple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const keys: Record<string, string> = {
  Mod: apple ? '⌘' : 'Ctrl',
  Alt: apple ? '⌥' : 'Alt',
  Shift: '⇧',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Enter: '↵',
  Tab: '⇥',
};

// Binding strings remain platform-neutral for storage and the native menu.
export function shortcutLabel(binding: string) {
  return binding
    .split('+')
    .map((key) => (key === 'Space' ? t('Espace') : (keys[key] ?? key)))
    .join(' ');
}

export function ariaShortcut(binding?: string) {
  const mod = apple ? 'Meta' : 'Control';
  return binding?.replace('Mod+', mod + '+');
}
