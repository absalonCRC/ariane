import { ariaShortcut, shortcutLabel } from '../i18n/shortcut';
import { useState } from 'react';
import { navigateOptions } from './buttonNavigation';
import { t, useLocale } from '../i18n';
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Link2,
  Image,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  FileCode2,
  Minus,
  Table2,
  NotebookText,
} from 'lucide-react';
import type { MarkdownFormat } from '../editor/formatMarkdown';

const shortcuts: Partial<Record<MarkdownFormat, string>> = { bold: 'Mod+B', italic: 'Mod+I' };
const actions = [
  ['bold', 'Gras', Bold],
  ['italic', 'Italique', Italic],
  ['strike', 'Barré', Strikethrough],
  ['inline-code', 'Code en ligne', Code],
  ['link', 'Lien', Link2],
  ['image', 'Image', Image],
  ['bullet', 'Liste à puces', List],
  ['numbered', 'Liste numérotée', ListOrdered],
  ['task', 'Liste de tâches', ListTodo],
  ['quote', 'Citation', Quote],
  ['code-block', 'Bloc de code', FileCode2],
  ['rule', 'Insérer un séparateur', Minus],
  ['table', 'Insérer un tableau', Table2],
  ['footnote', 'Note de bas de page', NotebookText],
] as const;

export function FormattingToolbar({
  onFormat,
  disabled,
}: {
  onFormat: (format: MarkdownFormat) => void;
  disabled: boolean;
}) {
  useLocale();
  const [entry, setEntry] = useState<MarkdownFormat>('bold');
  return (
    <div className="formatting-panel" role="group" aria-label={t('Formatage Markdown')}>
      <div className="formatting-heading">
        <span>{t('Formatage')}</span>
        <select
          aria-label={t('Niveau de titre')}
          disabled={disabled}
          value=""
          onChange={(event) => {
            if (event.target.value) onFormat(event.target.value as MarkdownFormat);
          }}
        >
          <option value="">{t('Titre…')}</option>
          <option value="paragraph">{t('Texte normal')}</option>
          {[1, 2, 3, 4, 5, 6].map((level) => (
            <option key={level} value={`heading-${level}`}>
              {t('Titre {0}', { 0: level })}
            </option>
          ))}
        </select>
      </div>
      <div
        className="formatting-actions"
        role="toolbar"
        aria-label={t('Mise en forme du texte')}
        onKeyDown={(event) => navigateOptions(event, actions.length / 2)}
      >
        {actions.map(([format, label, Icon]) => (
          <button
            key={format}
            tabIndex={entry === format ? 0 : -1}
            onFocus={() => setEntry(format)}
            type="button"
            aria-label={t(label)}
            aria-keyshortcuts={ariaShortcut(shortcuts[format])}
            data-hint={shortcuts[format] && t(label) + ' · ' + shortcutLabel(shortcuts[format])}
            disabled={disabled}
            onClick={() => onFormat(format)}
          >
            <Icon size={15} strokeWidth={1.7} />
          </button>
        ))}
      </div>
    </div>
  );
}
