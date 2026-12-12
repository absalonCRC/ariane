import { marginFontSize, type Settings } from '../contracts/settings';
import { t } from '../i18n';

export function MarginTextSize({
  value,
  onChange,
}: {
  value: Settings;
  onChange: (patch: Partial<Settings>) => void;
}) {
  const size = marginFontSize(value.marginFontSize);
  return (
    <label className="settings-row">
      <span className="settings-label">{t('Taille de la marge · {0} px', { 0: size })}</span>
      <input
        type="range"
        min="10"
        max="20"
        value={size}
        aria-label={t('Taille de la marge')}
        onChange={(event) => onChange({ marginFontSize: Number(event.target.value) })}
      />
    </label>
  );
}
