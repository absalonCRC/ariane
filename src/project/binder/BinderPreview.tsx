import { useLayoutEffect, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, FileText, Folder } from 'lucide-react';
import { createPortal } from 'react-dom';
import type { Project } from '../../contracts/project';
import { localeTag, t } from '../../i18n';
import { countWords } from '../../editor/countMetrics';
import { descendants } from '../tree';

interface Preview {
  id: string;
  x: number;
  top?: number;
  bottom?: number;
  width: number;
  maxHeight: number;
}
export function useBinderPreview(project: string, view: string, busy = false) {
  const [current, setCurrent] = useState<Preview | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const close = useCallback(() => {
    clear();
    setCurrent(null);
  }, [clear]);
  useEffect(() => {
    close();
    return clear;
  }, [project, view, busy, close, clear]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Escape' && (current || timer.current !== null)) {
        event.stopPropagation();
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', escape, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('resize', close);
    };
  }, [current, close]);
  function show(id: string, trigger: HTMLElement) {
    clear();
    if (busy || !trigger.isConnected) return;
    const rect = trigger.getBoundingClientRect();
    const edge = trigger.closest('aside')?.getBoundingClientRect().right ?? rect.right;
    const width = Math.min(342, window.innerWidth - 20);
    const maxHeight = Math.min(278, window.innerHeight - 20);
    if (edge + width + 20 <= window.innerWidth) {
      const top = Math.max(10, Math.min(rect.top, window.innerHeight - maxHeight - 10));
      setCurrent({ id, x: edge + 10, top, maxHeight, width });
    } else {
      // Above the list, the excerpt never intercepts the next row under the pointer.
      const listTop = trigger.closest('.tree')?.getBoundingClientRect().top ?? rect.top;
      const bottom = Math.max(10, window.innerHeight - listTop + 8);
      setCurrent({
        id,
        x: 10,
        width,
        bottom,
        maxHeight: Math.max(0, Math.min(maxHeight, window.innerHeight - bottom - 10)),
      });
    }
  }
  return {
    current,
    close,
    clear,
    show,
    enter(id: string, trigger: HTMLElement) {
      clear();
      if (current) show(id, trigger);
      else timer.current = setTimeout(() => show(id, trigger), 420);
    },
    leave() {
      clear();
      if (current) timer.current = setTimeout(close, 140);
    },
  };
}
function excerpt(project: Project, id: string) {
  const section = project.sections.find((s) => s.id === id);
  if (!section) return null;
  const scenes =
    section.kind === 'scene'
      ? [section]
      : descendants(project.sections, section.id).filter((s) => !s.trashed && s.kind === 'scene');
  const first = scenes.find((s) => s.text.trim());
  const last = [...scenes].reverse().find((s) => s.text.trim());
  const start = first?.text.trim() ?? '';
  const end = last === first ? start : (last?.text.trim() ?? '');
  const separate = first !== last || start.length > 290;
  const lead =
    separate && start.length > 140
      ? start
          .slice(0, 140)
          .replace(/\s+\S*$/, '')
          .replace(/[\uD800-\uDBFF]$/, '') + '…'
      : start;
  const tail =
    separate && end.length > 115
      ? '…' +
        end
          .slice(-115)
          .replace(/^\S*\s+/, '')
          .replace(/^[\uDC00-\uDFFF]/, '')
      : end;
  return {
    section,
    lead,
    tail: separate ? tail : '',
    count: section.kind === 'scene' ? countWords(start) : scenes.length,
  };
}

export function BinderPreview({
  project,
  preview,
}: {
  project: Project;
  preview: ReturnType<typeof useBinderPreview>;
}) {
  const item = preview.current;
  const data = useMemo(() => item && excerpt(project, item.id), [project.sections, item?.id]);
  const panel = useRef<HTMLElement>(null);
  const height = useRef(0);
  useLayoutEffect(() => {
    const node = panel.current;
    const previous = height.current;
    height.current = node?.offsetHeight ?? 0;
    if (node) node.scrollTop = 0;
    if (
      !node ||
      !previous ||
      previous === height.current ||
      !node.animate ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const animation = node.animate(
      [
        { height: previous + 'px', overflow: 'hidden' },
        { height: height.current + 'px', overflow: 'hidden' },
      ],
      { duration: 180, easing: 'cubic-bezier(.18,.76,.22,1)' },
    );
    return () => animation.cancel();
  }, [item?.id, item?.maxHeight, !!data]);
  if (!item || !data) return null;
  const { section, lead, tail, count } = data;
  const Icon = { folder: Folder, chapter: BookOpen, scene: FileText }[section.kind];
  const size = count.toLocaleString(localeTag());
  const length =
    section.kind === 'scene'
      ? size + ' ' + (count === 1 ? t('mot') : t('mots'))
      : t(count === 1 ? '{0} scène' : '{0} scènes', { 0: size });
  return createPortal(
    <aside
      ref={panel}
      id="binder-page-preview"
      className="binder-page-preview"
      data-compact={item.bottom !== undefined}
      role="status"
      aria-label={t('Aperçu de la page')}
      style={{
        left: item.x,
        top: item.top,
        bottom: item.bottom,
        width: item.width,
        maxHeight: item.maxHeight,
      }}
      onPointerEnter={preview.clear}
      onPointerLeave={preview.leave}
    >
      <div className="preview-meta">
        <Icon size={14} aria-hidden="true" />
        {{ folder: t('Section'), chapter: t('Chapitre'), scene: t('Scène') }[section.kind]}
        {section.included === false && ' · ' + t('Hors manuscrit')}
        <span>{length}</span>
      </div>
      <strong key={item.id}>{section.title || t('Sans titre')}</strong>
      <p>{lead || t('Page vide')}</p>
      {tail && (
        <p>
          <span>{tail}</span>
        </p>
      )}
    </aside>,
    document.body,
  );
}
