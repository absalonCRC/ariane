import { useId, useRef, useState } from 'react';
import type { Settings } from '../contracts/settings';
import { CircleCheck, Play, RotateCcw } from 'lucide-react';
import { localeTag, t } from '../i18n';

function GoalField({
  label,
  value,
  apply,
}: {
  label: string;
  value?: number;
  apply: (next?: number) => void;
}) {
  const hint = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const input = draft?.trim() ?? '';
  const next = input ? Number(input) : undefined;
  const valid =
    next === undefined || (/^\d+$/.test(input) && Number.isSafeInteger(next) && next > 0);
  function commit() {
    if (draft !== null && valid && next !== value) apply(next);
    setDraft(null);
  }
  return (
    <div className="goal-field">
      <label>
        {label}
        <input
          type="text"
          inputMode="numeric"
          aria-invalid={!valid || undefined}
          aria-describedby={!valid ? hint : undefined}
          placeholder={t('Sans objectif')}
          value={draft ?? value ?? ''}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (
              draft === null ||
              event.nativeEvent.isComposing ||
              !['Escape', 'Enter'].includes(event.key)
            )
              return;
            event.stopPropagation();
            event.preventDefault();
            if (event.key === 'Escape') setDraft(null);
            else if (valid) commit();
          }}
        />
      </label>
      {!valid && (
        <small id={hint} role="status">
          {t('Saisissez un nombre entier positif ou laissez le champ vide.')}
        </small>
      )}
    </div>
  );
}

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
        <GoalField
          key={key}
          label={t(
            key === 'projectGoal' ? 'Objectif du projet (mots)' : 'Objectif de la séance (mots)',
          )}
          value={value[key]}
          apply={(next) => onChange({ [key]: next })}
        />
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
          {!!goal && net >= goal && (
            <span className="session-reached">
              <CircleCheck size={14} aria-hidden="true" />
              {t('Objectif atteint')}
            </span>
          )}
        </p>
        {!!goal && (
          <progress
            aria-label={t('Objectif de la séance (mots)')}
            value={Math.min(goal, Math.max(net, 0))}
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
        <button
          type="button"
          onClick={() => {
            sessionHeading.current?.focus({ preventScroll: true });
            onChange({ sessionClosed: !value.sessionClosed });
          }}
        >
          {value.sessionClosed ? (
            <Play size={14} aria-hidden="true" />
          ) : (
            <CircleCheck size={15} aria-hidden="true" />
          )}
          {t(value.sessionClosed ? 'Reprendre la séance' : 'Terminer la séance')}
        </button>
      </div>
    </fieldset>
  );
}
