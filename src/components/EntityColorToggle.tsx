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
  const description = t('Une fois cette option désactivée, un trait fin sous chaque nom reprend la couleur de son type.');
  return (
    <label className={compact ? 'settings-row check-label' : 'preference-toggle'} title={description}>
      <span>{t('Colorer les entités reconnues')}</span>
      <input
        type="checkbox"
        aria-description={description}
        checked={value.entityHighlighting !== false}
        onChange={(event) => onChange({ entityHighlighting: event.target.checked })}
      />
    </label>
  );
}
