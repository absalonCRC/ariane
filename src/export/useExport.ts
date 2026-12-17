import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { t, useLocale } from '../i18n';
import { choosePath } from '../app/choosePath';
import { native, request } from '../platform/client';
import type { Project } from '../contracts/project';
import { descendants, manuscriptSections } from '../project/tree';

export function exportSections(
  sections: Project['sections'],
  active: string | null,
  scope: string,
) {
  return scope === 'section' && active
    ? descendants(sections, active).filter((s) => !s.trashed)
    : manuscriptSections(sections);
}

export function exportFilename(title: string, format: string) {
  const clean = title
    .replace(/[/\\:\u0000-\u001f]/gu, ' ')
    .replace(/ +/g, ' ')
    .trim()
    .replace(/^\.+/u, '')
    .trim();
  const suffix = '.' + format;
  const base = clean.toLowerCase().endsWith(suffix) ? clean.slice(0, -suffix.length) : clean;
  // Avoid splitting a surrogate pair or suggesting an overlong name to the save panel.
  const encoder = new TextEncoder();
  let length = suffix.length,
    name = '';
  for (const point of base) {
    length += encoder.encode(point).length;
    if (length > 255) break;
    name += point;
  }
  return (name.trim() || t('Sans titre')) + suffix;
}

type Progress = {
  state: 'ready' | 'working' | 'done' | 'error';
  result: string;
  phase?: 'saving' | 'destination' | 'writing' | 'cancelling';
  filename?: string;
  cancelError?: string;
  cancelled?: boolean;
};
const ready: Progress = { state: 'ready', result: '' };

// The job outlives its dialog, but never belongs to the next project or branch.
export function useExport(projectRef?: RefObject<Project | null>, generation = 0) {
  useLocale();
  const [format, setFormat] = useState(native ? 'pdf' : 'md');
  const [scope, setScope] = useState('project');
  const [progress, setProgress] = useState<Progress>(ready);
  const pending = useRef<{ id: string; writing: boolean; cancelling: boolean } | null>(null);
  const projectPath = projectRef?.current?.path;
  const branch = projectRef?.current?.activeBranch;
  useLayoutEffect(() => {
    setProgress(ready);
    setScope('project');
    return () => {
      pending.current = null;
    };
  }, [projectPath, branch, generation]);

  async function run(project: Project, active: string | null, flush: () => Promise<void>) {
    if (pending.current || progress.state !== 'ready') return;
    const job = { id: crypto.randomUUID(), writing: false, cancelling: false };
    const { path: owner, activeBranch } = project;
    const current = () =>
      pending.current === job &&
      (!projectRef ||
        (projectRef.current?.path === owner && projectRef.current.activeBranch === activeBranch));
    const section = scope === 'section' ? active : null;
    const title = section ? project.sections.find((s) => s.id === section)?.title : project.name;
    const filename = exportFilename(title || t('Sans titre'), format);
    pending.current = job;
    try {
      if (!current()) return;
      setProgress({ state: 'working', phase: 'saving', filename, result: '' });
      await flush();
      if (!current()) return;
      const sections = exportSections((projectRef?.current ?? project).sections, active, scope);
      if (!sections.some((s) => s.kind === 'scene'))
        throw new Error(t('Aucun texte inclus dans cet export.'));
      if (!native) {
        if (format !== 'md')
          throw new Error(
            t('Les exports PDF, Word et EPUB sont disponibles dans l’application macOS.'),
          );
        const text = sections.map((s) => '# ' + s.title + '\n\n' + s.text).join('\n\n');
        const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
        try {
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          link.click();
        } finally {
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        if (current()) setProgress({ state: 'done', result: filename });
        return;
      }
      setProgress({ state: 'working', phase: 'destination', filename, result: '' });
      const path = await choosePath('export', {
        title: t('Exporter le manuscrit'),
        name: filename,
        format,
      });
      if (!current()) return;
      if (!path) {
        setProgress(ready);
        return;
      }
      job.writing = true;
      setProgress({
        state: 'working',
        phase: 'writing',
        filename: path.split('/').pop(),
        result: '',
      });
      const result = await request('export', {
        projectPath: owner,
        branch: activeBranch,
        job: job.id,
        path,
        format,
        scope: section,
      });
      if (current()) setProgress({ state: 'done', result });
    } catch (e) {
      if (!current()) return;
      const message = e instanceof Error ? e.message : String(e);
      if (message === 'Export annulé.') setProgress({ ...ready, cancelled: true });
      else setProgress({ state: 'error', filename, result: message });
    } finally {
      if (pending.current === job) pending.current = null;
    }
  }

  async function cancel() {
    const job = pending.current;
    if (!job?.writing || job.cancelling) return;
    job.cancelling = true;
    setProgress((p) => ({ ...p, phase: 'cancelling', cancelError: undefined }));
    try {
      const accepted = await request('cancelExport', { job: job.id });
      if (!accepted) throw new Error(t('Impossible d’annuler l’export pour le moment.'));
      // Completion of the export itself decides whether the file was written.
    } catch (e) {
      if (pending.current !== job) return;
      job.cancelling = false;
      setProgress((p) => ({
        ...p,
        phase: 'writing',
        cancelError: e instanceof Error ? e.message : String(e),
      }));
    }
  }
  return {
    ...progress,
    format,
    scope,
    setFormat,
    setScope,
    run,
    cancel,
    reset: () => {
      if (!pending.current) setProgress(ready);
    },
  };
}
export type ExportJob = ReturnType<typeof useExport>;
