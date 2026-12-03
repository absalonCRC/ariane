import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';
import { t } from '../i18n';
import { entityColor, entityKind, type SelectedEntity } from '../enrichment/entityTypes';
import { contourMark } from './matchContours';

export const setMarginMatch = StateEffect.define<{ from: number; to: number }[]>();
export const marginMatches = StateField.define<{ from: number; to: number }[]>({
  create: () => [],
  update(value, tr) {
    if (tr.docChanged || tr.reconfigured) value = [];
    for (const effect of tr.effects) if (effect.is(setMarginMatch)) value = effect.value;
    return value;
  },
  provide: (field) =>
    EditorView.decorations.compute([field], (state) =>
      Decoration.set(
        state.field(field).map(({ from, to }) => contourMark('cm-margin-match', from, to)),
        true,
      ),
    ),
});

export const setEntityMarks = StateEffect.define<{
  mentions: SelectedEntity[];
  colors: Record<string, string>;
  enabled?: boolean;
  hidden?: boolean;
}>();
// Keep literal names through context edits; invalidate only a changed name.
// Positions follow the document in UTF-16, including within the edited line.
export const entityMarks = StateField.define<{
  mentions: SelectedEntity[];
  colors: Record<string, string>;
  enabled?: boolean;
  hidden?: boolean;
}>({
  create: () => ({ mentions: [], colors: {} }),
  update(value, tr) {
    if (tr.docChanged) {
      value = {
        ...value,
        mentions: value.mentions.flatMap((m) => {
          const from = tr.changes.mapPos(m.from, 1);
          const to = tr.changes.mapPos(m.to, -1);
          const name = tr.startState.sliceDoc(m.from, m.to);
          if (from >= to || tr.state.sliceDoc(from, to) !== name) return [];
          // Extending a name at either edge changes its identity too.
          const word = /[\p{L}\p{N}_]/u;
          if (
            (from > 0 &&
              word.test(tr.state.sliceDoc(from - 1, from)) &&
              (m.from === 0 || !word.test(tr.startState.sliceDoc(m.from - 1, m.from)))) ||
            (to < tr.state.doc.length &&
              word.test(tr.state.sliceDoc(to, to + 1)) &&
              (m.to === tr.startState.doc.length ||
                !word.test(tr.startState.sliceDoc(m.to, m.to + 1))))
          )
            return [];
          return [
            {
              ...m,
              from,
              to,
              blockFrom: m.blockFrom === undefined ? undefined : tr.changes.mapPos(m.blockFrom, 1),
              blockTo: m.blockTo === undefined ? undefined : tr.changes.mapPos(m.blockTo, -1),
            },
          ];
        }),
      };
    }
    for (const effect of tr.effects) if (effect.is(setEntityMarks)) value = effect.value;
    return value;
  },
  provide: (field) =>
    EditorView.decorations.compute([field, 'doc'], (state) => {
      const { mentions, colors, enabled, hidden } = state.field(field);
      if (hidden) return Decoration.none;
      return Decoration.set(
        mentions.flatMap((m, index) => {
          if (m.from < 0 || m.to > state.doc.length || m.from >= m.to) return [];
          let node = syntaxTree(state).resolveInner(m.from, 1);
          for (;;) {
            if (/Code|URL|LinkMark|HTML/.test(node.name)) return [];
            if (!node.parent) break;
            node = node.parent;
          }
          return [
            Decoration.mark({
              class: 'cm-entity ' + (m.sourceId ? 'cm-entity-known' : 'cm-entity-new'),
              attributes: {
                style: `--entity-color:${entityColor(m.kind, colors)}`,
                ...(enabled === false ? { 'data-underline': '' } : {}),
                'data-entity': String(index),
                title: `${t(entityKind(m.kind))} · ${m.sourceId ? t('Fiche existante') : t('Identifier cette entité')} · ${t('Cliquer pour consulter')}`,
              },
            }).range(m.from, m.to),
          ];
        }),
        true,
      );
    }),
});
function entityAtTarget(view: EditorView, target: EventTarget | null) {
  const element = (target as Element | null)?.closest?.<HTMLElement>('[data-entity]');
  if (!element || !view.contentDOM.contains(element)) return null;
  return view.state.field(entityMarks).mentions[Number(element.dataset.entity)] ?? null;
}

function sameOccurrence(a: SelectedEntity, b: SelectedEntity) {
  return a.section === b.section && a.from === b.from && a.to === b.to && a.sourceId === b.sourceId;
}

export function entityInteractions(
  open: (mention: SelectedEntity) => void,
  hover: (mention: SelectedEntity | null, view: EditorView) => void,
) {
  return ViewPlugin.fromClass(
    class {
      private current: SelectedEntity | null = null;
      constructor(readonly view: EditorView) {}
      preview(mention: SelectedEntity | null) {
        const next = mention?.sourceId ? mention : null;
        if (this.current === next || (this.current && next && sameOccurrence(this.current, next)))
          return;
        this.current = next;
        hover(next, this.view);
      }
      update(update: ViewUpdate) {
        const current = this.current;
        if (!current) return;
        const marks = update.state.field(entityMarks);
        if (
          update.docChanged ||
          marks.hidden ||
          (marks !== update.startState.field(entityMarks) &&
            !marks.mentions.some((m) => sameOccurrence(current, m)))
        )
          this.preview(null);
      }
      destroy() {
        this.preview(null);
      }
    },
    {
      eventHandlers: {
        click(event, view) {
          if (!view.state.selection.main.empty) return false;
          const mention = entityAtTarget(view, event.target);
          if (mention) open(mention);
          return false;
        },
        pointerover(event, view) {
          if (event.pointerType !== 'touch' && !event.buttons)
            this.preview(entityAtTarget(view, event.target));
        },
        pointerout(event, view) {
          if (event.pointerType !== 'touch')
            this.preview(event.buttons ? null : entityAtTarget(view, event.relatedTarget));
        },
      },
    },
  );
}
