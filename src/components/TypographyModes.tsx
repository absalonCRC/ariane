import { t, useLocale } from '../i18n';
import type { Settings } from '../contracts/settings';
import { navigateOptions } from './buttonNavigation';
import { PreviewButton } from './PreviewButton';
type WritingFont = Settings['font'];
const names = { literary: 'EB Garamond', sans: 'Figtree', mono: 'Source Code Pro' };
const writingFontLabels: Record<WritingFont, string> = {
  literary: 'Littéraire · EB Garamond',
  sans: 'Sans empattement · Figtree',
  mono: 'Chasse fixe · Source Code Pro',
};
export function TypographyModes({
  value,
  onChange,
  onPreview,
  showNames = false,
}: {
  value: WritingFont;
  onChange: (font: WritingFont) => void;
  onPreview?: (font: WritingFont | null) => void;
  showNames?: boolean;
}) {
  useLocale();
  return (
    <div className="settings-row" role="group" aria-label={t('Typographie')}>
      <span className="settings-label">
        {t('Typographie')}
        {!showNames && <small>{names[value]}</small>}
      </span>
      <div onKeyDown={navigateOptions} className="segmented font-mode-options">
        {(['literary', 'sans', 'mono'] as const).map((font) => (
          <PreviewButton
            key={font}
            value={font}
            label={t(writingFontLabels[font])}
            active={value === font}
            onSelect={() => onChange(font)}
            onPreview={onPreview}
          >
            <span className={'font-mode-icon font-mode-' + font} aria-hidden="true">
              Aa
            </span>
            {showNames && <span>{names[font]}</span>}
          </PreviewButton>
        ))}
      </div>
    </div>
  );
}
