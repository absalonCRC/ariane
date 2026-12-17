import { useLayoutEffect, useRef, type ReactNode, type UIEventHandler, type RefObject } from 'react';
import { useReducedMotion } from '../../components/useReducedMotion';
import { Editor } from '../../editor/Editor';
import type { EditorHandle, EditorProps } from '../../editor/types';
import { DocumentTitle } from '../../components/DocumentTitle';
import { t } from '../../i18n';
import type { TitleTagInput } from '../../tags/useTitleTagInput';
interface WritingSurfaceProps {
  historyMode: boolean;
  projectName: string;
  selected?: { id: string; title: string; included?: boolean };
  editorRef: RefObject<EditorHandle | null>;
  editorProps: EditorProps;
  onScroll: UIEventHandler<HTMLDivElement>;
  onScrollEnd: UIEventHandler<HTMLDivElement>;
  onTitle: (title: string) => void | Promise<void>;
  titleTagInput?: TitleTagInput;
  onChooseTexts: () => void;
  onAdd: () => void;
  children: ReactNode;
}
/** Title and editor retain one scroll container and their original mount conditions. */
export function WritingSurface({
  historyMode,
  projectName,
  selected,
  editorRef,
  editorProps,
  onScroll,
  onScrollEnd,
  onTitle,
  onChooseTexts,
  onAdd,
  children,
  titleTagInput,
}: WritingSurfaceProps) {
  const { settings, projectPath, sections } = editorProps;
  const column = useRef<HTMLDivElement>(null);
  const page = settings.continuous ? projectPath : selected?.id;
  const previous = useRef(page);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const changed = page !== previous.current;
    previous.current = page;
    if (!changed || reduced || historyMode) return;
    // Keep CodeMirror mounted with its selection and exact line coordinates.
    const host = column.current?.querySelector<HTMLElement>('.editor-host');
    const ink = host?.animate?.([{ opacity: 0.84 }, { opacity: 1 }], {
      duration: 190, easing: 'ease-out',
    });
    return () => ink?.cancel();
  }, [page, reduced, historyMode]);
  return (
    <div
      ref={column}
      className="manuscript-column"
      onScroll={onScroll}
      onScrollEnd={onScrollEnd}
      hidden={historyMode}
      inert={historyMode}
      style={
        {
          '--typewriter-line-half': `${(settings.fontSize * (editorProps.lineHeightPreview ?? settings.lineHeight ?? 1.5)) / 2}px`,
        } as React.CSSProperties
      }
    >
      <DocumentTitle
        key={page}
        title={settings.continuous ? projectName : selected?.title || ''}
        readOnly={settings.continuous}
        onEnter={() => editorRef.current?.focus()}
        onCommit={onTitle}
        tagInput={settings.continuous ? undefined : titleTagInput}
      />
      {!settings.continuous && selected?.included === false && (
        <p className="working-text-label">{t('Texte de travail · Hors manuscrit')}</p>
      )}
      <Editor ref={editorRef} {...editorProps} />
      {children}
      {!sections.length &&
        (settings.continuous ? (
          <div className="empty-manuscript">
            <p>{t('Aucun texte inclus dans le manuscrit.')}</p>
            <button onClick={onChooseTexts}>{t('Choisir les textes dans la bibliothèque')}</button>
          </div>
        ) : (
          <button className="add-first-scene" onClick={onAdd}>
            {t('Ajouter une scène à cette section')}
          </button>
        ))}
    </div>
  );
}
