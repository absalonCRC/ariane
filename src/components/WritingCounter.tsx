import { t, useLocale, localeTag } from '../i18n';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  AlignLeft,
  CaseSensitive,
  Check,
  CircleCheck,
  Play,
  Pause,
  RotateCcw,
  Target,
  WholeWord,
} from 'lucide-react';
import { usePomodoro } from '../timer/usePomodoro';
import { durations, formatTime } from '../timer/pomodoro';
import type { Settings } from '../contracts/settings';
import type { GoalUnit } from '../contracts/project';
import { useDisclosureKeys } from './useDisclosureKeys';
import { Presence } from './Presence';
type GoalDraft = { value: string; unit: GoalUnit; count: number };
type Mode = Settings['countMode'];
export function WritingCounter({
  words,
  characters,
  lines,
  notes,
  notesStatus,
  sceneGoal,
  sceneGoalUnit = 'words',
  sceneGoalCount,
  readGoalCount,
  canSetSceneGoal = true,
  sceneKey,
  onSceneGoalChange,
  onSceneGoalError,
  showSceneGoal = true,
  mode,
  modeOnly = false,
  canPeek,
  onChange,
}: {
  words: number;
  characters: number;
  lines: number;
  notes: number;
  notesStatus: 'loading' | 'ready' | 'error';
  sceneGoal?: number;
  sceneGoalUnit?: GoalUnit;
  sceneGoalCount?: number;
  readGoalCount?: (unit: GoalUnit) => number;
  canSetSceneGoal?: boolean;
  sceneKey?: string;
  onSceneGoalChange?: (goal: number, unit: GoalUnit) => Promise<void>;
  onSceneGoalError?: (error: unknown) => void;
  showSceneGoal?: boolean;
  mode: Mode;
  modeOnly?: boolean;
  canPeek?: () => boolean;
  onChange: (mode: Mode) => void;
}) {
  useLocale();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<GoalDraft | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const pendingSave = useRef<GoalDraft | null>(null);
  const counter = useRef<HTMLButtonElement>(null);
  const goalButton = useRef<HTMLButtonElement>(null);
  const navigate = useDisclosureKeys(counter, open, setOpen, 'horizontal');
  useEffect(() => {
    setDraft(null);
    setSavingGoal(false);
    pendingSave.current = null;
  }, [sceneKey]);
  useLayoutEffect(() => {
    if (!showSceneGoal || modeOnly) {
      setOpen(false);
      setDraft(null);
    }
  }, [showSceneGoal, modeOnly]);
  useEffect(() => {
    if (!open) setDraft(null);
  }, [open]);
  const root = useRef<HTMLDivElement>(null);
  const pointerDown = useRef(false);
  const pendingClose = useRef(false);
  useEffect(() => {
    const parent = root.current?.parentElement;
    let frame = 0;
    const down = () => {
      pointerDown.current = true;
    };
    const up = () => {
      pointerDown.current = false;
      if (!pendingClose.current) return;
      pendingClose.current = false;
      frame = requestAnimationFrame(() => {
        if (!root.current?.contains(document.activeElement)) setOpen(false);
      });
    };
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    const enter = () => clearTimeout(closeTimer);
    const leave = () => {
      enter();
      closeTimer = setTimeout(() => {
        if (pointerDown.current) pendingClose.current = true;
        else if (!root.current?.contains(document.activeElement)) setOpen(false);
      }, 135);
    };
    parent?.addEventListener('pointerenter', enter);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    window.addEventListener('blur', up);
    parent?.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      window.removeEventListener('blur', up);
      enter();
      parent?.removeEventListener('pointerenter', enter);
      parent?.removeEventListener('pointerleave', leave);
    };
  }, []);
  const { timer, ms, toggle, reset } = usePomodoro();
  const phase =
    timer.phase === 'focus'
      ? t('Concentration')
      : timer.phase === 'break'
        ? t('Pause')
        : t('Pause longue');
  const running = timer.deadline !== null;
  const started = running || timer.completed > 0 || timer.remainingMs !== durations.focus;
  const progress = Math.max(0, Math.min(1, 1 - ms / durations[timer.phase]));
  const showTimer = !modeOnly && started;
  const showGoal = !modeOnly && showSceneGoal;
  const hasGoalControl = showGoal && sceneGoal !== undefined && !!onSceneGoalChange;
  const timerHue = Math.round((8 + 132 * progress) * 100) / 100;
  const id = useId();
  const count = mode === 'characters' ? characters : mode === 'lines' ? lines : words;
  const goalUnits = {
    words: t('mots'),
    characters: t('caractères'),
    sentences: t('phrases'),
    chapters: t('chapitres'),
  };
  const singularGoalUnits = {
    words: t('mot'),
    characters: t('caractère'),
    sentences: t('phrase'),
    chapters: t('chapitre'),
  };
  const goalUnit = (amount: number, unit: GoalUnit) =>
    (amount === 1 ? singularGoalUnits : goalUnits)[unit];
  const format = (amount: number) => amount.toLocaleString(localeTag());
  const goalAmount = (amount: number, unit: GoalUnit) =>
    `${format(amount)} ${goalUnit(amount, unit)}`;
  const goalScope = (unit: GoalUnit) =>
    unit === 'chapters' ? t('Objectif de séance') : t('Objectif de scène');
  const current = sceneGoalCount ?? words;
  const goalProgress = sceneGoal ? Math.max(0, Math.min(100, (current / sceneGoal) * 100)) : 0;
  const reached = !!sceneGoal && current >= sceneGoal;
  const goalState = sceneGoal
    ? reached
      ? t('Objectif atteint')
      : t('Encore {0}', { 0: goalAmount(sceneGoal - current, sceneGoalUnit) })
    : '';
  const goalDetail = sceneGoal
    ? `${goalScope(sceneGoalUnit)} · ${format(current)} / ${goalAmount(sceneGoal, sceneGoalUnit)} · ${goalState}`
    : undefined;
  const preview = (unit: GoalUnit) =>
    readGoalCount?.(unit) ??
    (unit === sceneGoalUnit
      ? current
      : unit === 'characters'
        ? characters
        : unit === 'words'
          ? words
          : 0);
  const target = Number(draft?.value);
  const valid = !!draft?.value.trim() && Number.isSafeInteger(target) && target >= 0;
  const closeGoal = () => {
    setDraft(null);
    goalButton.current?.focus({ preventScroll: true });
  };
  const save = async (value: number, unit: GoalUnit) => {
    if (!draft || pendingSave.current || !onSceneGoalChange) return;
    // Keep focus inside the form while the submitting button is disabled.
    root.current
      ?.querySelector<HTMLInputElement>('.counter-goal-editor input')
      ?.focus({ preventScroll: true });
    pendingSave.current = draft;
    setSavingGoal(true);
    try {
      await onSceneGoalChange(value, unit);
      if (pendingSave.current !== draft) return;
      if (root.current?.contains(document.activeElement)) closeGoal();
      else setDraft(null);
    } catch (error) {
      if (pendingSave.current === draft) onSceneGoalError?.(error);
    } finally {
      if (pendingSave.current === draft) {
        pendingSave.current = null;
        setSavingGoal(false);
      }
    }
  };
  const unit =
    mode === 'characters'
      ? count === 1
        ? t('caractère')
        : t('caractères')
      : mode === 'lines'
        ? count === 1
          ? t('ligne')
          : t('lignes')
        : count === 1
          ? t('mot')
          : t('mots');
  const noteCount =
    notesStatus === 'loading'
      ? '…'
      : notesStatus === 'error'
        ? '—'
        : notes.toLocaleString(localeTag());
  const noteUnit = notesStatus === 'ready' && notes === 1 ? t('note') : t('notes');
  const noteDescription =
    notesStatus === 'loading'
      ? t('Recherche des notes du vault en cours')
      : notesStatus === 'error'
        ? t('Nombre de notes du vault indisponible')
        : t('{0} {1} du vault {2} pour le passage affiché', {
            0: noteCount,
            1: noteUnit,
            2: notes === 1 ? t('suggérée') : t('suggérées'),
          });
  const countLabel = `${count.toLocaleString(localeTag())} ${unit}`;
  const hint = modeOnly ? undefined : t('Compteur et minuteur · survoler ou cliquer');
  const detail = modeOnly ? '' : ` · ${noteDescription}`;
  const goalLabel =
    !modeOnly && sceneGoal
      ? ` · ${t('Objectif : {0} {1}', { 0: format(sceneGoal), 1: goalUnit(sceneGoal, sceneGoalUnit) })} · ${goalState}`
      : '';
  const paused = started && !running;
  const time = formatTime(ms);
  const timerState = time + (paused ? t(' en pause') : '');
  const timerLabel = showTimer ? ` · ${phase} ${timerState}` : '';
  const timerAction = running
    ? t('Mettre le minuteur en pause')
    : paused
      ? t('Reprendre le minuteur')
      : t('Démarrer le minuteur');
  return (
    <div
      ref={root}
      className="writing-counter"
      data-open={open}
      data-timer-active={showTimer}
      data-scene-goal={!modeOnly && !!sceneGoal}
      data-show-scene-goal={showGoal}
      data-goal-reached={reached}
      style={
        showTimer
          ? ({
              '--timer-hue': `${timerHue}deg`,
              '--timer-progress': progress,
            } as CSSProperties)
          : undefined
      }
      data-mode={mode}
      onPointerEnter={(e) => {
        if (!e.buttons && e.pointerType !== 'touch' && canPeek?.() !== false) setOpen(true);
      }}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          if (pointerDown.current) pendingClose.current = true;
          else setOpen(false);
        }
      }}
      onKeyDown={(e) => {
        if (!draft) navigate(e);
        if (
          open &&
          e.key === 'Escape' &&
          !e.defaultPrevented &&
          !e.nativeEvent.isComposing &&
          e.nativeEvent.keyCode !== 229
        ) {
          if (draft) {
            if (!savingGoal) closeGoal();
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          counter.current?.focus({ preventScroll: true });
          setOpen(false);
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <svg className="writing-capsule" aria-hidden="true">
        <path id={id + '-contour'} />
        {!modeOnly && !!sceneGoal && (
          <>
            <defs>
              <linearGradient id={id + '-goal'}>
                <stop stopColor="var(--goal-start)" stopOpacity=".25" />
                <stop offset="100%" stopColor="var(--goal-end)" stopOpacity=".18" />
              </linearGradient>
              <filter
                id={id + '-feather'}
                filterUnits="userSpaceOnUse"
                x="0"
                y="0"
                width="100%"
                height="100%"
              >
                <feGaussianBlur stdDeviation="21 0" />
              </filter>
              <clipPath id={id + '-clip'}>
                <use href={'#' + id + '-contour'} />
              </clipPath>
            </defs>
            <rect
              className="counter-scene-progress"
              filter={`url(#${id}-feather)`}
              clipPath={`url(#${id}-clip)`}
              fill={`url(#${id}-goal)`}
              height="100%"
              style={{ width: `${goalProgress}%` }}
            />
          </>
        )}
      </svg>
      <button
        ref={counter}
        className="counter-value"
        data-hint={hint}
        aria-description={hint}
        aria-label={`${countLabel}${detail}${goalLabel}${timerLabel} · ${t('Ouvrir la barre')}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(true);
        }}
      >
        <span key={mode} className="count-digits">{format(count).split('').reverse().map((digit, index) => (
          <span key={index + digit}>{digit}</span>
        )).reverse()}</span> {unit}
        {!modeOnly && (notesStatus !== 'ready' || notes > 0) && <span className="counter-notes">{` · ${noteCount} ${noteUnit}`}</span>}
        {showTimer && (
          <span className="counter-timer-inline" aria-hidden="true" data-paused={paused}>
            <span className="counter-clock-mark">{paused ? <Pause size={11} /> : '·'}</span>
            {timer.phase !== 'focus' ? t('pause ') : ''}
            {time}
          </span>
        )}
      </button>
      <div
        id={id}
        className="counter-choices"
        role="toolbar"
        aria-label={t(modeOnly ? 'Compteur' : 'Compteur et Pomodoro')}
        aria-hidden={!open}
        inert={!open}
      >
        {hasGoalControl && (
          <>
            <button
              type="button"
              ref={goalButton}
              className="counter-goal-button"
              aria-controls={draft ? id + '-goal' : undefined}
              aria-description={goalDetail}
              data-tooltip={goalDetail}
              aria-disabled={savingGoal}
              aria-label={sceneGoal ? t('Modifier l’objectif') : t('Définir un objectif')}
              aria-expanded={!!draft}
              onClick={() => {
                if (savingGoal) return;
                if (draft) closeGoal();
                else
                  setDraft({
                    value: sceneGoal ? String(sceneGoal) : '',
                    unit: sceneGoalUnit,
                    count: preview(sceneGoalUnit),
                  });
              }}
            >
              {reached ? (
                <CircleCheck size={15} aria-hidden="true" />
              ) : (
                <Target size={15} aria-hidden="true" />
              )}
              {sceneGoal ? (
                <span>
                  {format(sceneGoal)}
                  <span className="counter-goal-unit"> {goalUnit(sceneGoal, sceneGoalUnit)}</span>
                </span>
              ) : null}
            </button>
            <span className="counter-separator" aria-hidden="true" />
          </>
        )}
        {(
          [
            ['characters', t('Caractères'), CaseSensitive],
            ['words', t('Mots'), WholeWord],
            ['lines', t('Lignes'), AlignLeft],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            className="counter-mode"
            aria-label={label}
            data-tooltip={label}
            aria-pressed={mode === value}
            onClick={() => {
              onChange(value);
              counter.current?.focus({ preventScroll: true });
              setOpen(false);
            }}
          >
            <Icon size={15} strokeWidth={1.6} aria-hidden="true" />
          </button>
        ))}
        {!modeOnly && (
          <>
            <span
              className="pomodoro-time"
              data-tooltip={phase}
              data-paused={paused}
              role="timer"
              aria-label={`${phase} : ${timerState}`}
            >
              {paused && <Pause size={11} aria-hidden="true" />}
              {time}
            </span>
            <button
              className="pomodoro-action"
              data-running={running}
              aria-label={timerAction}
              onClick={(event) => {
                // A pointer click in WebKit can leave the toolbar without a focused button.
                event.currentTarget.focus({ preventScroll: true });
                toggle();
              }}
            >
              <Play size={13} aria-hidden="true" />
              <Pause size={13} aria-hidden="true" />
            </button>
            <button
              className="pomodoro-action"
              aria-label={t('Recommencer le cycle Pomodoro')}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                reset();
              }}
            >
              <RotateCcw size={14} />
            </button>
          </>
        )}
      </div>
      <div className="counter-goal-slot">
        <Presence kind="anchored">
          {draft && open && hasGoalControl && (
            <form
              id={id + '-goal'}
              className="counter-goal-editor"
              aria-labelledby={id + '-scope'}
              aria-busy={savingGoal}
              onSubmit={(event) => {
                event.preventDefault();
                if (valid) void save(target, draft.unit);
              }}
            >
              <h2 id={id + '-scope'}>
                <Target size={17} aria-hidden="true" />
                {goalScope(draft.unit)}
              </h2>
              <label>
                {t('Objectif')}
                <input
                  autoFocus
                  type="number"
                  min="0"
                  max={Number.MAX_SAFE_INTEGER}
                  step="1"
                  required
                  readOnly={savingGoal}
                  value={draft.value}
                  onFocus={(event) => event.currentTarget.select()}
                  aria-describedby={id + '-preview'}
                  aria-invalid={!!draft.value && !valid}
                  onChange={(event) => setDraft({ ...draft, value: event.target.value })}
                />
              </label>
              <label>
                {t('Unité de l’objectif')}
                <select
                  disabled={savingGoal}
                  value={draft.unit}
                  onChange={(event) => {
                    const unit = event.target.value as GoalUnit;
                    setDraft({ ...draft, unit, count: preview(unit) });
                  }}
                >
                  {(['characters', 'words', 'sentences', 'chapters'] as const).map((unit) => (
                    <option
                      key={unit}
                      value={unit}
                      disabled={!canSetSceneGoal && unit !== 'chapters'}
                    >
                      {goalUnits[unit]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="counter-goal-preview" id={id + '-preview'} role="status">
                {draft.unit === 'chapters' && (
                  <small>{t('Chapitres modifiés pendant cette séance')}</small>
                )}
                {draft.value && !valid ? (
                  <span className="error-text">
                    {t('Saisissez un nombre entier positif ou nul.')}
                  </span>
                ) : valid && target === 0 ? (
                  t('Retirer l’objectif')
                ) : (
                  <>
                    <span>
                      {valid
                        ? `${format(draft.count)} / ${goalAmount(target, draft.unit)}`
                        : goalAmount(draft.count, draft.unit)}
                    </span>
                    {valid &&
                      (draft.count >= target ? (
                        <strong>
                          <Check size={14} aria-hidden="true" />
                          {t('Objectif atteint')}
                        </strong>
                      ) : (
                        <strong>
                          {Math.floor((100 * draft.count) / target).toLocaleString(localeTag(), {
                            style: 'unit',
                            unit: 'percent',
                          })}
                        </strong>
                      ))}
                    <div aria-hidden="true">
                      <span
                        style={{
                          transform: `scaleX(${valid ? Math.min(1, draft.count / target) : 0})`,
                        }}
                      />
                    </div>
                  </>
                )}
              </div>
              <div className="counter-goal-actions">
                {!!sceneGoal && (
                  <button
                    type="button"
                    className="remove-goal"
                    disabled={savingGoal}
                    aria-label={t('Retirer l’objectif')}
                    onClick={() => void save(0, sceneGoalUnit)}
                  >
                    {t('Retirer')}
                  </button>
                )}
                <button type="button" disabled={savingGoal} onClick={closeGoal}>
                  {t('Annuler')}
                </button>
                <button className="primary" type="submit" disabled={savingGoal || !valid}>
                  {savingGoal ? t('Enregistrement…') : t('Enregistrer')}
                </button>
              </div>
            </form>
          )}
        </Presence>
      </div>
      {!modeOnly && (
        <span className="sr-only" aria-live="polite">
          {started ? phase : ''}
        </span>
      )}
    </div>
  );
}
