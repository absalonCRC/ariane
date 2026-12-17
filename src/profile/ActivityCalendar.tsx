import { CalendarDays, ChevronDown } from 'lucide-react';
import { AnimatedDetails } from '../components/AnimatedDetails';
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { localeTag, t, useLocale } from '../i18n';
import { calendarDays, localDay, type WritingActivityStore } from './writingActivity';

export function ActivityCalendar({
  activity,
  goalProgress,
}: {
  activity: WritingActivityStore;
  goalProgress?: string;
}) {
  const locale = useLocale();
  const data = useSyncExternalStore(activity.subscribe, activity.snapshot, activity.snapshot);
  const today = localDay(new Date()),
    currentYear = Number(today.slice(0, 4));
  const [selected, setSelected] = useState(today);
  const year = Number(selected.slice(0, 4));
  const [preview, setPreview] = useState<string>();
  const shown = preview ?? selected;
  function select(day: string) {
    setPreview(undefined);
    setSelected(day);
  }
  const returnToToday = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = viewport.current;
    const reveal = () => {
      const cell = grid.current?.querySelector<HTMLButtonElement>(`[data-day="${selected}"]`);
      if (!element || !cell || element.scrollWidth <= element.clientWidth) return;
      const bounds = element.getBoundingClientRect(),
        target = cell.getBoundingClientRect();
      if (target.left < bounds.left + 3 || target.right > bounds.right - 3)
        element.scrollLeft += target.left - bounds.left - (element.clientWidth - target.width) / 2;
    };
    if (returnToToday.current) {
      returnToToday.current = false;
      grid.current?.querySelector<HTMLButtonElement>('[aria-current="date"]')?.focus();
    }
    reveal();
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    observer.observe(element);
    return () => observer.disconnect();
  }, [selected, year]);
  const days = useMemo(() => calendarDays(year), [year]),
    weeks = days.length / 7;
  const firstYear = Math.min(Number(data.startedOn.slice(0, 4)), currentYear);
  const years = Array.from(
    { length: currentYear - firstYear + 1 },
    (_, index) => currentYear - index,
  );
  const entries = Object.entries(data.days).filter(
    ([day]) => day.startsWith(`${year}-`) && day <= today,
  );
  const words = entries.reduce((sum, [, entry]) => sum + Math.max(0, entry.netWords), 0);
  const number = (value: number) => value.toLocaleString(localeTag());
  const formatDate = useMemo(
    () => new Intl.DateTimeFormat(localeTag(), { day: 'numeric', month: 'long', year: 'numeric' }),
    [locale],
  );
  const dateLabel = (day: string) => formatDate.format(new Date(`${day}T12:00:00`));
  function description(day: string) {
    if (day < data.startedOn) return t('Avant le début du suivi');
    if (day > today) return t('À venir');
    const entry = data.days[day];
    if (!entry) return t('Aucune activité');
    if (entry.netWords <= 0) return t('Jour d’écriture · 0 mot ajouté net');
    return entry.netWords === 1
      ? t('1 mot ajouté net')
      : t('{0} mots ajoutés nets', { 0: number(entry.netWords) });
  }
  const intensity = (day: string) => {
    const entry = data.days[day];
    if (!entry) return 0;
    return entry.netWords >= 500 ? 4 : entry.netWords >= 200 ? 3 : entry.netWords >= 50 ? 2 : 1;
  };
  // Moving across the calendar only changes the caption.
  const cells = useMemo(
    () =>
      days.map((day, index) =>
        !day.startsWith(`${year}-`) ? (
          <span key={day} />
        ) : (
          <button
            key={day}
            data-day={day}
            data-level={intensity(day)}
            data-untracked={day < data.startedOn || day > today || undefined}
            data-no-hint=""
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') setPreview(day);
            }}
            onPointerLeave={() => setPreview(undefined)}
            aria-label={`${dateLabel(day)} · ${description(day)}`}
            aria-current={day === today ? 'date' : undefined}
            aria-pressed={day === selected}
            tabIndex={day === selected ? 0 : -1}
            onFocus={() => select(day)}
            onClick={() => select(day)}
            onKeyDown={(event) => {
              const offset = {
                ArrowUp: -1,
                ArrowDown: 1,
                ArrowLeft: -7,
                ArrowRight: 7,
                Home: -(index % 7),
                End: 6 - (index % 7),
              }[event.key];
              if (offset === undefined) return;
              event.preventDefault();
              const candidate = days[index + offset];
              const target =
                event.key === 'Home' && candidate < `${year}-01-01`
                  ? `${year}-01-01`
                  : event.key === 'End' && candidate > `${year}-12-31`
                    ? `${year}-12-31`
                    : candidate;
              if (target?.startsWith(`${year}-`))
                grid.current?.querySelector<HTMLButtonElement>(`[data-day="${target}"]`)?.focus();
            }}
          />
        ),
      ),
    [data, days, selected, today, locale],
  );
  return (
    <section className="writing-calendar" aria-labelledby="writing-calendar-title">
      <header>
        <div>
          <h2 id="writing-calendar-title">{t('Au fil des jours')}</h2>
          <p>
            {t('Jours d’écriture : {0} · Mots ajoutés nets : {1}', {
              0: number(entries.length),
              1: number(words),
            })}
          </p>
          {goalProgress && <p className="calendar-goals">{goalProgress}</p>}
        </div>
        <div className="calendar-controls">
          <button
            type="button"
            className="calendar-today"
            onClick={() => {
              if (selected === today)
                grid.current?.querySelector<HTMLButtonElement>('[aria-current="date"]')?.focus();
              else {
                returnToToday.current = true;
                select(today);
              }
            }}
          >
            <CalendarDays size={15} aria-hidden="true" />
            {t('Aujourd’hui')}
          </button>
          <label>
            <span className="calendar-year-label">{t('Année')}</span>
            <select
              aria-label={t('Année')}
              value={year}
              onChange={(event) => {
                const next = Number(event.target.value);
                select(next === currentYear ? today : `${next}-12-31`);
              }}
            >
              {years.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <div className="calendar-body">
        <div className="calendar-weekdays" aria-hidden="true">
          {[t('Lun'), '', t('Mer'), '', t('Ven'), '', ''].map((label, index) => (
            <span key={index}>{label}</span>
          ))}
        </div>
        <div className="calendar-overflow" ref={viewport} onScroll={() => setPreview(undefined)}>
          <div
            className="calendar-chart"
            style={{ '--calendar-weeks': weeks } as React.CSSProperties}
          >
            <div className="calendar-months" aria-hidden="true">
              {Array.from({ length: weeks }, (_, week) => {
                const day = days
                  .slice(week * 7, week * 7 + 7)
                  .find((value) => value.startsWith(`${year}-`));
                if (!day) return <span key={week} />;
                const date = new Date(`${day}T12:00:00`);
                const previousDay = days
                  .slice(Math.max(0, (week - 1) * 7), week * 7)
                  .find((value) => value.startsWith(`${year}-`));
                const show = !previousDay || previousDay.slice(5, 7) !== day.slice(5, 7);
                return (
                  <span key={week}>
                    {show ? date.toLocaleDateString(localeTag(), { month: 'short' }) : ''}
                  </span>
                );
              })}
            </div>
            <div
              className="calendar-cells"
              ref={grid}
              role="group"
              aria-label={t('Calendrier d’activité d’écriture')}
            >
              {cells}
            </div>
          </div>
        </div>
      </div>
      <div className="calendar-caption">
        <p aria-live={preview ? 'off' : 'polite'}>
          <strong>{dateLabel(shown)}</strong>
          <span>{description(shown)}</span>
        </p>
        <div className="calendar-legend" aria-label={t('Intensité de l’écriture')}>
          <span>{t('Moins')}</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <i key={level} data-level={level} aria-hidden="true" />
          ))}
          <span>{t('Plus')}</span>
        </div>
      </div>
      <AnimatedDetails
        className="calendar-help"
        summary={
          <>
            <ChevronDown size={14} aria-hidden="true" />
            {t('Comment l’activité est-elle calculée ?')}
          </>
        }
      >
        <p className="calendar-explanation">
          {t(
            'Suivi local depuis le {0} pour tous vos projets sur cet appareil. Les suppressions et les annulations ajustent le total du jour. Les jours de réécriture comptent aussi.',
            { 0: dateLabel(data.startedOn) },
          )}
        </p>
        <p className="calendar-explanation">
          {t(
            'Les jours antérieurs ne sont pas mesurés. Les imports, restaurations et captures rapides ne sont pas comptés.',
          )}
        </p>
      </AnimatedDetails>
    </section>
  );
}
