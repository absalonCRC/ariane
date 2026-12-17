import { t } from '../i18n';
import type { Settings } from '../contracts/settings';
export function EntityColorToggle({
  value,
  onChange,
  compact = false,
}: {
  value: Settings;
  onChange: (value: Partial<Settings>) => void;
  compact?: boolean;
}) {
  const label = t('Colorer les entités reconnues');
  const description = t('Une fois cette option désactivée, un trait fin sous chaque nom reprend la couleur de son type.');
  return (
    <label className={compact ? 'settings-row check-label' : 'preference-toggle'} title={description}>
      <span>{label}</span>
      <input
        type="checkbox"
        aria-label={label}
        aria-description={description}
        checked={value.entityHighlighting !== false}
        onChange={(event) => onChange({ entityHighlighting: event.target.checked })}
      />
    </label>
  );
}
