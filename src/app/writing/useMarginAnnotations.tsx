import type { Annotation } from '../../contracts/annotations';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { EditorHandle, VisibleText } from '../../editor/types';
import { t } from '../../i18n';
import type { AnnotationTarget } from '../../project/annotations';
import type { InlineAnnotationTools } from '../../project/useInlineAnnotations';

type Draft = {
  previous?: Annotation;
  id: string;
  scope: string | undefined;
  target: AnnotationTarget;
  note: string;
};

export function useMarginAnnotations(
  tools: InlineAnnotationTools | undefined,
  viewport: VisibleText | null,
  editor: RefObject<EditorHandle | null>,
  visible: boolean,
  fail: (error: unknown) => void,
) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef<Promise<void> | null>(null);
  const settled = useRef<WeakSet<Draft>>(new WeakSet());
  const active = draft && draft.scope === tools?.scope ? draft : null;
  const rows =
    tools && visible && viewport?.bounds
      ? viewport.paragraphs.flatMap((line) => {
          const anchor = line.marginAnchor;
          if (!anchor || line.top < viewport.bounds!.top || line.top >= viewport.bounds!.bottom)
            return [];
          return [{ ...line, anchor, id: `annotation:${anchor.section}:${anchor.from}` }];
        })
      : [];

  const commit = (): Promise<void> => {
    if (pending.current) return pending.current;
    if (!tools || !active || settled.current.has(active)) return Promise.resolve();
    if (!active.note.trim() || active.previous?.note === active.note) {
      setDraft(null);
      return Promise.resolve();
    }
    setSaving(true);
    const task = tools
      .save(active.target, active.note, active.previous)
      .then(() => {
        // Focus may return to CodeMirror before React unmounts the field.
        settled.current.add(active);
        setDraft((current) =>
          current?.id === active.id && current.scope === active.scope ? null : current,
        );
      })
      .finally(() => {
        pending.current = null;
        setSaving(false);
      });
    pending.current = task;
    return task;
  };
  const finish = useRef(commit);
  finish.current = commit;
  const register = tools?.registerFlusher;
  useEffect(() => register?.(() => finish.current()), [register]);

  const editingVisible = !!active && rows.some((line) => line.id === active.id);
  useEffect(() => {
    if (active && !editingVisible) void finish.current().catch(fail);
  }, [active?.target.requestId, editingVisible, fail]);

  const slots = new Map(
    rows.flatMap((line) => {
      const notes =
        tools?.entries.filter(
          ({ annotation, section, from }) =>
            annotation.margin &&
            !annotation.done &&
            section === line.anchor.section &&
            from >= line.anchor.from &&
            from < line.anchor.to,
        ) ?? [];
      const editing = active?.id === line.id;
      if (!notes.length && !editing) return [];
      return [
        [
          line.id,
          {
            top: line.top,
            height: 22 * (notes.length + Number(editing && !active.previous)),
            content: (
              <div className="margin-annotation-content">
                {notes.map(({ annotation }) =>
                  editing && active.previous?.id === annotation.id ? null : (
                    <p key={annotation.id}>
                      <button
                        type="button"
                        disabled={!!active || saving}
                        data-tooltip={t('Modifier l’annotation')}
                        onClick={() => {
                          const target = editor.current?.captureMarginLine?.(
                            line.anchor,
                            line.text,
                          );
                          if (target)
                            setDraft({
                              id: line.id,
                              scope: tools?.scope,
                              target,
                              previous: annotation,
                              note: annotation.note,
                            });
                        }}
                      >
                        {annotation.note}
                      </button>
                    </p>
                  ),
                )}
                {editing && (
                  <div className="margin-annotation-edit" data-text={active.note}>
                    <textarea
                      autoFocus
                      aria-label={t('Annotation')}
                      rows={1}
                      maxLength={20000}
                      readOnly={saving}
                      value={active.note}
                      onChange={(event) => setDraft({ ...active, note: event.target.value })}
                      onBlur={() => {
                        void commit().catch(fail);
                      }}
                      onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                        if (event.key === 'Escape' && !saving) {
                          event.preventDefault();
                          event.stopPropagation();
                          settled.current.add(active);
                          setDraft(null);
                          editor.current?.focus();
                        } else if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault();
                          event.stopPropagation();
                          void commit()
                            .then(() => editor.current?.focus())
                            .catch(fail);
                        }
                      }}
                    />
                  </div>
                )}
              </div>
            ),
          },
        ] as const,
      ];
    }),
  );
  return {
    rows,
    slots,
    editing: !!active || saving,
    start(id: string) {
      if (active || saving) return;
      const line = rows.find((row) => row.id === id);
      if (!line) return;
      const target = editor.current?.captureMarginLine?.(line.anchor, line.text);
      if (target) setDraft({ id, scope: tools?.scope, target, note: '' });
    },
  };
}
