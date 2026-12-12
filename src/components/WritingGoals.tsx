import { useRef } from 'react';
import type { Settings } from '../contracts/settings';
import { CircleCheck, RotateCcw } from 'lucide-react';
import { localeTag, t } from '../i18n';

export function WritingGoals({
  value,
  onChange,
}: {
  value: Settings;
  onChange: (patch: Partial<Settings>) => void;
}) {
  const sessionHeading = useRef<HTMLHeadingElement>(null);
  const net = value.sessionWords ?? 0;
  const goal = value.sessionGoal;
  const display = (amount: number) => amount.toLocaleString(localeTag());
  const reset = t('Le compteur de mots et de chapitres de la séance repart à zéro.');
  return (
    <fieldset className="writing-goals">
      <legend className="sr-only">{t('Objectifs d’écriture')}</legend>
      {(['projectGoal', 'sessionGoal'] as const).map((key) => (
        <label key={key}>
          {t(key === 'projectGoal' ? 'Objectif du projet (mots)' : 'Objectif de la séance (mots)')}
          <input
            type="number"
            min="1"
            placeholder={t('Sans objectif')}
            step="1"
            value={value[key] ?? ''}
            onChange={({ currentTarget }) => {
              const target = currentTarget.valueAsNumber;
              if (!currentTarget.value || (Number.isSafeInteger(target) && target > 0))
                onChange({ [key]: currentTarget.value ? target : undefined });
            }}
          />
        </label>
      ))}
      <label className="preference-toggle">
        <span>{t('Afficher les objectifs dans le profil')}</span>
        <input
          type="checkbox"
          checked={value.showGoals !== false}
          onChange={(e) => onChange({ showGoals: e.target.checked })}
        />
      </label>
      <div className="session-summary" role="status">
        <h3 ref={sessionHeading} tabIndex={-1}>
          {value.sessionClosed ? t('Séance terminée') : t('Séance en cours')}
        </h3>
        <p>
          <strong>{display(net)}</strong>
          {!!goal && <span> / {display(goal)}</span>}{' '}
          {Math.abs(goal ?? net) === 1 ? t('mot net') : t('mots nets')}
        </p>
        {!!goal && (
          <progress
            aria-label={t('Objectif de la séance (mots)')}
            value={Math.max(net, 0)}
            max={goal}
          />
        )}
      </div>
      <div className="settings-actions">
        <button
          type="button"
          aria-description={reset}
          data-tooltip={reset}
          onClick={() =>
            onChange({ sessionWords: 0, sessionClosed: false, sessionWrittenChapters: [] })
          }
        >
          <RotateCcw size={14} aria-hidden="true" />
          {t('Nouvelle séance')}
        </button>
        {!value.sessionClosed && (
          <button
            type="button"
            onClick={() => {
              sessionHeading.current?.focus({ preventScroll: true });
              onChange({ sessionClosed: true });
            }}
          >
            <CircleCheck size={15} aria-hidden="true" />
            {t('Terminer la séance')}
          </button>
        )}
      </div>
    </fieldset>
  );
}
