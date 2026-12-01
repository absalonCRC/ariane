import { useLayoutEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { t } from '../i18n';

export function CaptureDocument({ text }: { text: string }) {
  const host = useRef<HTMLDivElement>(null);
  const label = t('Capture rapide');
  useLayoutEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: text,
        extensions: [
          markdown(),
          EditorView.lineWrapping,
          EditorState.readOnly.of(true),
          EditorView.editable.of(false),
          EditorView.contentAttributes.of({ 'aria-label': label, tabindex: '0' }),
        ],
      }),
    });
    view.focus();
    return () => view.destroy();
  }, [text, label]);
  return <div className="capture-document" ref={host} />;
}
