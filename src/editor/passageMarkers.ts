import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view';
import { t } from '../i18n';
import { immersiveWriting } from './focus';
import { formulationColors } from '../project/writingAids';
import type { Span } from './composite';
import { editorAids } from './writingAids';

export interface MarkerRange {
  section: string;
  from: number;
  to: number;
  text: string;
}

export const updateAnnotationMarkers = StateEffect.define<MarkerRange[]>();
// Applying localized phrases rebuilds CodeMirror's view plugins, even for an
// unchanged document. Keep resolved ranges with the scene's editor state.
const annotationRanges = StateField.define<MarkerRange[]>({
  create: () => [],
  update(ranges, transaction) {
    for (const effect of transaction.effects)
      if (effect.is(updateAnnotationMarkers)) ranges = effect.value;
    return ranges;
  },
});

type Kind = 'trials' | 'annotations';
export type OpenMarker = (kind: Kind, range: MarkerRange, trigger: HTMLButtonElement, backwards?: boolean) => void;

class Chevron extends WidgetType {
  constructor(
    readonly kind: Kind,
    readonly range: MarkerRange,
    readonly open: OpenMarker,
    readonly position: string,
  ) {
    super();
  }
  override eq(other: Chevron) {
    return (
      this.kind === other.kind &&
      this.position === other.position &&
      this.range.section === other.range.section &&
      this.range.from === other.range.from &&
      this.range.to === other.range.to &&
      this.range.text === other.range.text
    );
  }
  toDOM(view: EditorView) {
    const button = view.dom.ownerDocument.createElement('button');
    button.type = 'button';
    button.className = 'cm-passage-chevron';
    button.dataset.kind = this.kind;
    button.dataset.section = this.range.section;
    button.dataset.from = String(this.range.from);
    button.setAttribute(
      'aria-label',
      t(this.kind === 'trials' ? 'Formulation suivante' : 'Annotations'),
    );
    if (this.kind === 'annotations') button.setAttribute('aria-haspopup', 'dialog');
    if (this.kind === 'trials') {
      button.dataset.position = this.position;
      button.dataset.noHint = '';
      const counter = button.ownerDocument.createElement('span');
      counter.className = 'trial-number';
      counter.dataset.position = this.position;
      counter.setAttribute('aria-hidden', 'true');
      button.append(counter);
      button.setAttribute('aria-description', t('{0} · Flèches pour comparer', { 0: this.position }));
      button.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight');
      button.addEventListener('keydown', (event) => {
        if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
        if (!['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        this.open(this.kind, this.range, button, event.key === 'ArrowLeft');
      });
    }
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', (event) => this.open(this.kind, this.range, button, event.shiftKey));
    return button;
  }
}

export function passageMarkers(spans: StateField<Span[]>, open: OpenMarker) {
  return ViewPlugin.fromClass(
    class {
      decorations = Decoration.none;
      private order = new Map<string, string[]>();
      constructor(view: EditorView) {
        this.paint(view);
      }
      update(update: import('@codemirror/view').ViewUpdate) {
        if (
          update.startState.field(annotationRanges) !== update.state.field(annotationRanges) ||
          update.docChanged ||
          update.viewportChanged ||
          update.startState.readOnly !== update.state.readOnly ||
          update.startState.facet(immersiveWriting) !== update.state.facet(immersiveWriting) ||
          editorAids(update.startState) !== editorAids(update.state)
        )
          this.paint(update.view);
      }
      paint(view: EditorView) {
        if (view.state.readOnly || view.state.facet(immersiveWriting)) {
          this.decorations = Decoration.none;
          return;
        }
        const sections = new Map(view.state.field(spans).map((span) => [span.id, span]));
        const markers = new Map<
          string,
          { range: MarkerRange; kind: Kind; end: number; alternatives: string[] }
        >();
        const add = (kind: Kind, range: MarkerRange, alternative?: string) => {
          const span = sections.get(range.section);
          if (!span || range.from < 0 || span.from + range.to > span.to) return;
          const end = span.from + range.to;
          if (
            !view.visibleRanges.some(({ from, to }) => end >= from && end <= to) ||
            view.state.sliceDoc(span.from + range.from, end) !== range.text
          )
            return;
          const key = `${kind}:${range.section}:${range.from}:${range.to}`;
          const existing = markers.get(key);
          if (existing && alternative) existing.alternatives.push(alternative);
          else if (!existing)
            markers.set(key, { kind, range, end, alternatives: alternative ? [alternative] : [] });
        };
        for (const aid of editorAids(view.state)) {
          const span = sections.get(aid.section);
          if (
            span &&
            aid.kind === 'trial' &&
            aid.from !== null &&
            aid.value !== aid.quote &&
            aid.value.trim()
          ) {
            const from = aid.from - span.from;
            add(
              'trials',
              {
                section: aid.section,
                from,
                to: from + aid.quote.length,
                text: aid.quote,
              },
              aid.value,
            );
          }
        }
        for (const annotation of view.state.field(annotationRanges)) add('annotations', annotation);
        const visible = new Map<string, string[]>();
        this.decorations = Decoration.set(
          [...markers.values()].flatMap(({ kind, range, end, alternatives }) => {
            let position = '';
            if (alternatives.length) {
              const key = range.section + ':' + range.from;
              const options = [range.text, ...alternatives];
              const previous = this.order.get(key);
              const index = previous?.indexOf(range.text) ?? -1;
              const same = previous && index >= 0 && previous.length === options.length &&
                options.every((item, i) => previous[(i + index) % previous.length] === item);
              visible.set(key, same ? previous : options);
              position = (same ? index + 1 : 1) + '/' + options.length;
            }
            const marker = Decoration.widget({
              widget: new Chevron(kind, range, open, position),
              side: 1,
            }).range(end);
            if (!alternatives.length) return [marker];
            const color = formulationColors([range.text, ...alternatives]).get(range.text);
            const wording = Decoration.mark({
              class: 'cm-formulation-current',
              attributes: { style: `color: ${color}` },
            });
            return [wording.range(end - range.text.length, end), marker];
          }),
          true,
        );
        this.order = visible;
      }
    },
    { provide: () => annotationRanges, decorations: (plugin) => plugin.decorations },
  );
}
