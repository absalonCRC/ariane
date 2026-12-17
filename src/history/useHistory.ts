import { t, useLocale } from '../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { request } from '../platform/client';
import type { HistoryState, Version } from '../contracts/history';
import type { Project } from '../contracts/project';
import { comparePassages, reprisePassage, sectionChanges } from './comparison';
import { descendants } from '../project/tree';
import type { HistoryProps } from './types';

export function useHistory(p: HistoryProps) {
  const locale = useLocale();
  const [tab, setTab] = useState<'changes' | 'history' | 'variants'>(p.initialTab ?? 'changes');
  const [history, setHistory] = useState<HistoryState>({ activeBranch: 'main', branches: [] });
  const [epoch, setEpoch] = useState(0);
  const [promoting, setPromoting] = useState<Version | null>(null);
  const [origin, setOrigin] = useState<Version | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [moreVersions, setMoreVersions] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('current');
  const [loaded, setLoaded] = useState<{ left: Version | null; right: Version | null }>({
    left: null,
    right: null,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    p.onBusyChange?.(busy);
    return () => p.onBusyChange?.(false);
  }, [busy, p.onBusyChange]);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [scope, setScope] = useState('project');
  const [scene, setScene] = useState(
    p.project.sections.find((s) => s.id === p.active && s.kind === 'scene')?.id ??
      p.project.sections.find((s) => s.kind === 'scene')?.id ??
      '',
  );
  useEffect(() => {
    if (!p.active) return;
    const activeScene = descendants(p.project.sections, p.active).find((s) => s.kind === 'scene');
    if (activeScene) setScene(activeScene.id);
  }, [p.active, p.project.sections]);
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [view, setView] = useState<'source' | 'reading'>('reading');
  const [showIdentical, setShowIdentical] = useState(false);
  const [confirm, setConfirm] = useState<Version | null>(null);
  const [restoreError, setRestoreError] = useState('');
  useEffect(() => {
    setConfirm(null);
    setRestoreError('');
  }, [p.project.path, p.project.activeBranch, leftId, rightId, tab, epoch]);
  const [changeIndex, setChangeIndex] = useState(-1);
  const diffRef = useRef<HTMLDivElement>(null);
  const seenVersionRevision = useRef(p.versionRevision ?? 0);
  const currentVersionRevision = useRef(p.versionRevision ?? 0);
  currentVersionRevision.current = p.versionRevision ?? 0;
  useEffect(() => {
    let alive = true;
    const revisionAtStart = p.versionRevision ?? 0;
    seenVersionRevision.current = revisionAtStart;
    void p
      .flush()
      .then(() =>
        Promise.all([
          request('versions'),
          request('historyState', { projectPath: p.project.path }),
        ]),
      )
      .then(([values, state]) => {
        if (alive) {
          if (currentVersionRevision.current === revisionAtStart) {
            setVersions(values);
            setMoreVersions(values.length === 50);
          }
          setHistory(state?.branches ? state : { activeBranch: 'main', branches: [] });
          const branch = state?.branches?.find((b) => b.id === state.activeBranch);
          setLeftId(
            branch?.headVersion ??
              values.find((v) => !v.automatic && !v.scope)?.id ??
              branch?.baseVersion ??
              values[0]?.id ??
              'current',
          );
        }
      })
      .catch((e) => {
        if (alive) {
          setError(String(e));
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [p.project.path, epoch]);
  useEffect(() => {
    const revision = p.versionRevision ?? 0;
    if (busy || revision === seenVersionRevision.current) return;
    const previousRevision = seenVersionRevision.current;
    seenVersionRevision.current = revision;
    let alive = true;
    let completed = false;
    const pages = Math.max(1, Math.ceil(versions.length / 50));
    void (async () => {
      const all: Version[] = [];
      let lastPage: Version[] = [];
      for (let page = 0; page < pages; page++) {
        lastPage = await request('versions', { offset: page * 50 });
        if (!alive) return;
        all.push(...lastPage);
        if (lastPage.length < 50) break;
      }
      completed = true;
      setVersions(all);
      setMoreVersions(lastPage.length === 50);
      if (!versions.length && leftId === 'current' && all.length) setLeftId(all[0].id);
    })().catch((error) => {
      if (alive) setError(String(error));
    });
    return () => {
      alive = false;
      if (!completed && seenVersionRevision.current === revision)
        seenVersionRevision.current = previousRevision;
    };
  }, [p.versionRevision, p.project.path, epoch, busy]);
  useEffect(() => {
    if (!leftId) return;
    let alive = true;
    setLoading(true);
    setError('');
    Promise.all([
      leftId === 'current' ? null : request('version', { id: leftId }),
      rightId === 'current' ? null : request('version', { id: rightId }),
    ])
      .then(([left, right]) => {
        if (alive) setLoaded({ left, right });
      })
      .catch((e) => {
        if (alive) setError(String(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [leftId, rightId, p.project.path, epoch]);
  const comparisonVersions = [...versions];
  for (const version of [loaded.left, loaded.right])
    if (version && !comparisonVersions.some((v) => v.id === version.id))
      comparisonVersions.unshift(version);
  const incompatible =
    loaded.left?.scope && loaded.right?.scope && loaded.left.scope !== loaded.right.scope;
  const entries = useMemo(() => {
    let left = (loaded.left?.sections ?? p.project.sections).filter((s) => !s.trashed);
    let right = (loaded.right?.sections ?? p.project.sections).filter((s) => !s.trashed);
    const selectedScope = loaded.left?.scope || loaded.right?.scope;
    if (selectedScope) {
      left = descendants(left, selectedScope);
      right = descendants(right, selectedScope);
    }
    const ids = [...new Set([...left, ...right].map((s) => s.id))];
    return ids.map((id) => {
      const a = left.find((s) => s.id === id),
        b = right.find((s) => s.id === id);
      return {
        id,
        left: a,
        right: b,
        title: b?.title || a?.title || t('Sans titre'),
        changed: !a || !b || a.text !== b.text || sectionChanges(a, b).length > 0,
      };
    });
  }, [loaded, p.project.sections, locale]);
  const visible = entries.filter((e) => !onlyChanged || e.changed);
  const selected = visible.find((e) => e.id === scene) ?? visible[0];
  const metadata = sectionChanges(selected?.left, selected?.right);
  const identicalText =
    !!selected?.left && !!selected.right && selected.left.text === selected.right.text;
  const showComparison = !identicalText || showIdentical;
  const rows = useMemo(
    () =>
      showComparison ? comparePassages(selected?.left?.text ?? '', selected?.right?.text ?? '') : [],
    [showComparison, selected?.left?.text, selected?.right?.text],
  );
  const changes = rows.flatMap((r, i) => (r.changed ? [i] : []));
  const added = rows.reduce(
    (n, r) =>
      n +
      r.words
        .filter((w) => w.added)
        .reduce((sum, w) => sum + (w.value.match(/[\p{L}\p{N}]+/gu)?.length ?? 0), 0),
    0,
  );
  const removed = rows.reduce(
    (n, r) =>
      n +
      r.words
        .filter((w) => w.removed)
        .reduce((sum, w) => sum + (w.value.match(/[\p{L}\p{N}]+/gu)?.length ?? 0), 0),
    0,
  );
  useEffect(() => {
    setChangeIndex(-1);
    setShowIdentical(false);
    if (diffRef.current) diffRef.current.scrollTop = 0;
  }, [p.project.path, selected?.id, leftId, rightId]);
  async function capture() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await p.flush();
      const version = promoting
        ? await request('promoteVersion', {
            projectPath: p.project.path,
            id: promoting.id,
            name: name.trim(),
          })
        : await request('capture', {
            name: name.trim(),
            scope: scope === 'project' ? null : p.active,
          });
      setPromoting(null);
      setVersions(await request('versions'));
      setLeftId(version.id);
      setRightId('current');
      setName('');
      setCreating(false);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function restore() {
    if (!confirm || busy || loading || confirm !== loaded.left || confirm.id !== leftId) return;
    setBusy(true);
    setRestoreError('');
    try {
      await p.flush();
      p.onRestore(await request('restore', { id: confirm.id }));
      setConfirm(null);
      p.onClose();
    } catch (e) {
      setRestoreError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function apply(index: number) {
    const live = p.project.sections.find((s) => s.id === selected?.id);
    if (!live || rightId !== 'current' || busy) return;
    setBusy(true);
    setError('');
    try {
      const revision = live.revision;
      await p.flush();
      await request('capture', { name: t('Avant reprise de passage'), scope: live.id });
      await p.onApply(live.id, reprisePassage(live.text, rows[index]), revision);
      setVersions(await request('versions'));
      setChangeIndex(-1);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function changed(next: Project) {
    p.onRestore(next);
    setLoaded({ left: null, right: null });
    setRightId('current');
    setLeftId('');
    setLoading(true);
    setEpoch((v) => v + 1);
  }
  async function switchBranch(id: string, write = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await (p.checkpoint ?? p.flush)();
      await changed(await request('switchBranch', { projectPath: p.project.path, id }));
      if (write) p.onClose();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  function nextChange(direction: number) {
    if (!changes.length) return;
    const next =
      changeIndex < 0
        ? direction > 0
          ? 0
          : changes.length - 1
        : (changeIndex + direction + changes.length) % changes.length;
    setChangeIndex(next);
    const target = diffRef.current?.querySelector<HTMLElement>(`[data-change="${changes[next]}"]`);
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const nearby = rect.bottom > -innerHeight / 2 && rect.top < innerHeight * 1.5;
    const smooth = nearby && window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;
    target.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'instant' });
  }
  return {
    tab,
    setTab,
    history,
    promoting,
    setPromoting,
    origin,
    setOrigin,
    versions,
    setVersions,
    moreVersions,
    setMoreVersions,
    loadingMore,
    setLoadingMore,
    leftId,
    setLeftId,
    rightId,
    setRightId,
    loaded,
    loading,
    busy,
    setBusy,
    error,
    setError,
    name,
    setName,
    creating,
    setCreating,
    scope,
    setScope,
    setScene,
    onlyChanged,
    setOnlyChanged,
    view,
    setView,
    confirm,
    restoreError,
    setRestoreError,
    setConfirm,
    changeIndex,
    diffRef,
    comparisonVersions,
    incompatible,
    visible,
    selected,
    metadata,
    identicalText,
    showComparison,
    setShowIdentical,
    rows,
    changes,
    added,
    removed,
    capture,
    restore,
    apply,
    changed,
    switchBranch,
    nextChange,
  };
}
export type HistoryController = ReturnType<typeof useHistory>;
