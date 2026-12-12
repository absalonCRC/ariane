import { t, useLocale, localeTag } from '../i18n';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { AlignLeft, CaseSensitive, Play, Pause, RotateCcw, Target, WholeWord } from 'lucide-react';
import { usePomodoro } from '../timer/usePomodoro';
import { durations, formatTime } from '../timer/pomodoro';
import type { Settings } from '../contracts/settings';
import type { GoalUnit } from '../contracts/project';
import { Presence } from './Presence';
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
  sceneKey,
  onSceneGoalChange,
  onSceneGoalError,
  showSceneGoal = true,
  mode,
  modeOnly = false,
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
  sceneKey?: string;
  onSceneGoalChange?: (goal: number, unit: GoalUnit) => Promise<void>;
  onSceneGoalError?: (error: unknown) => void;
  showSceneGoal?: boolean;
  mode: Mode;
  modeOnly?: boolean;
  onChange: (mode: Mode) => void;
}) {
  useLocale();
  const [open, setOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');
  const [goalUnitDraft, setGoalUnitDraft] = useState<GoalUnit>('words');
  const [savingGoal, setSavingGoal] = useState(false);
  const activeSceneKey = useRef(sceneKey);
  activeSceneKey.current = sceneKey;
  useEffect(() => {
    setEditingGoal(false);
    setSavingGoal(false);
  }, [sceneKey, showSceneGoal, modeOnly]);
  useEffect(() => {
    if (!open) setEditingGoal(false);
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
    const leave = () => {
      if (!root.current?.contains(document.activeElement)) setOpen(false);
    };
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
  const goalUnitLabel =
    (sceneGoal === 1 ? singularGoalUnits : goalUnits)[sceneGoalUnit] ?? goalUnits.words;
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
      ? ` · ${t('Objectif : {0} {1}', { 0: sceneGoal.toLocaleString(localeTag()), 1: goalUnitLabel })}`
      : '';
  const timerLabel = showTimer
    ? ` · ${phase} ${formatTime(ms)}${running ? '' : t(' en pause')}`
    : '';
  return (
    <div
      ref={root}
      className="writing-counter"
      data-open={open}
      data-timer-active={showTimer}
      data-scene-goal={!modeOnly && !!sceneGoal}
      data-show-scene-goal={showGoal}
      style={showTimer ? ({ '--timer-hue': `${timerHue}deg` } as CSSProperties) : undefined}
      data-mode={mode}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'touch') setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (
          e.relatedTarget instanceof Node &&
          e.currentTarget.parentElement?.contains(e.relatedTarget)
        )
          return;
        if (!e.currentTarget.contains(document.activeElement)) setOpen(false);
      }}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          if (pointerDown.current) pendingClose.current = true;
          else setOpen(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (editingGoal) {
            setEditingGoal(false);
            root.current?.querySelector<HTMLButtonElement>('.counter-goal-button')?.focus();
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          root.current?.querySelector<HTMLButtonElement>('.counter-value')?.focus();
          setOpen(false);
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {!modeOnly && !!sceneGoal && (
        <svg className="counter-scene-progress" aria-hidden="true">
          <rect
            x="0.75"
            y="0.75"
            width="calc(100% - 1.5px)"
            height="calc(100% - 1.5px)"
            rx="15"
            pathLength="100"
            strokeDasharray={`${Math.max(0, Math.min(100, ((sceneGoalCount ?? words) / sceneGoal) * 100))} 100`}
          />
        </svg>
      )}
      <Presence>{editingGoal && open && showGoal && (
        <form
          className="counter-goal-editor"
          onSubmit={async (event) => {
            event.preventDefault();
            const value = Number(goalDraft);
            if (
              savingGoal ||
              !goalDraft.trim() ||
              !Number.isSafeInteger(value) ||
              value < 0 ||
              !onSceneGoalChange
            )
              return;
            const target = sceneKey;
            setSavingGoal(true);
            try {
              await onSceneGoalChange(value, goalUnitDraft);
              if (activeSceneKey.current === target) {
                const returnFocus = root.current?.contains(document.activeElement);
                setEditingGoal(false);
                if (returnFocus)
                  root.current?.querySelector<HTMLButtonElement>('.counter-goal-button')?.focus();
              }
            } catch (error) {
              onSceneGoalError?.(error);
            } finally {
              if (activeSceneKey.current === target) setSavingGoal(false);
            }
          }}
        >
          <label>
            {t('Objectif')}
            <input
              autoFocus
              type="number"
              min="0"
              max={Number.MAX_SAFE_INTEGER}
              step="1"
              required
              value={goalDraft}
              onChange={(event) => setGoalDraft(event.target.value)}
            />
          </label>
          <label>
            {t('Unité de l’objectif')}
            <select value={goalUnitDraft} onChange={(event) => setGoalUnitDraft(event.target.value as GoalUnit)}>
              {(['characters', 'words', 'sentences', 'chapters'] as const).map((unit) => (
                <option key={unit} value={unit}>{goalUnits[unit]}</option>
              ))}
            </select>
          </label>
          {goalUnitDraft === 'chapters' && (
            <small className="counter-goal-session">{t('Chapitres modifiés pendant cette séance')}</small>
          )}
          <button className="primary" type="submit" disabled={savingGoal}>
            {savingGoal ? t('Enregistrement…') : t('Enregistrer')}
          </button>
          <button
            type="button"
            disabled={savingGoal}
            onClick={() => {
              setEditingGoal(false);
              root.current?.querySelector<HTMLButtonElement>('.counter-goal-button')?.focus();
            }}
          >
            {t('Annuler')}
          </button>
        </form>
      )}</Presence>
      <button
        className="counter-value"
        data-hint={hint}
        aria-description={hint}
        aria-label={`${countLabel}${detail}${goalLabel}${timerLabel} · ${t('Ouvrir la barre')}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(true)}
      >
        {countLabel}
        {!modeOnly && <span className="counter-notes">{` · ${noteCount} ${noteUnit}`}</span>}
        {showTimer && (
          <span className="counter-timer-inline" aria-hidden="true">
            {' '}
            · {timer.phase !== 'focus' ? t('pause ') : ''}
            {formatTime(ms)}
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
        {sceneGoal !== undefined && onSceneGoalChange && showGoal && (
          <>
            <button
              type="button"
              className="counter-goal-button"
              aria-label={sceneGoal ? t('Modifier l’objectif') : t('Définir un objectif')}
              aria-expanded={editingGoal}
              onClick={() => {
                setGoalDraft(sceneGoal ? String(sceneGoal) : '');
                setGoalUnitDraft(sceneGoalUnit);
                setEditingGoal(true);
              }}
            >
              <Target size={14} aria-hidden="true" />
              {sceneGoal ? `${sceneGoal.toLocaleString(localeTag())} ${goalUnitLabel}` : null}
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
              root.current?.querySelector<HTMLButtonElement>('.counter-value')?.focus();
              setOpen(false);
            }}
          >
            <Icon size={15} strokeWidth={1.6} aria-hidden="true" />
          </button>
        ))}
        {!modeOnly && (
          <>
            <span className="pomodoro-time" title={phase} aria-label={`${phase} : ${formatTime(ms)}`}>
              {formatTime(ms)}
            </span>
            <button
              className="pomodoro-action"
              aria-label={running ? t('Mettre le minuteur en pause') : t('Démarrer le minuteur')}
              onClick={toggle}
            >
              {running ? <Pause size={12} /> : <Play size={12} />}
            </button>
            <button
              className="pomodoro-action"
              aria-label={t('Recommencer le cycle Pomodoro')}
              onClick={reset}
            >
              <RotateCcw size={12} />
            </button>
          </>
        )}
      </div>
      {!modeOnly && (
        <span className="sr-only" aria-live="polite">
          {started ? phase : ''}
        </span>
      )}
    </div>
  );
}
