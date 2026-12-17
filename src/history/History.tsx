import { Dialog } from '../components/Dialog';
import { shortcutLabel } from '../i18n/shortcut';
import { positionHighlight } from '../components/controlHighlight';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { usePhraseAlignment } from './usePhraseAlignment';
import { ComparisonRows } from './ComparisonRows';
import { ComparisonFormulations } from './ComparisonFormulations';
import { WorkspacePageHeading } from '../components/WorkspacePageHeading';
import { localizeMessage, t } from '../i18n';
import { createPortal } from 'react-dom';
import { request } from '../platform/client';
import type { Version } from '../contracts/history';
import type { HistoryProps } from './types';
import { useHistory } from './useHistory';
import { HistoryTools } from './HistoryTools';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Columns2,
  GitBranch,
  History as HistoryIcon,
  Plus,
} from 'lucide-react';
import { VersionTimeline, versionDate } from './VersionTimeline';
import { Variants } from './Variants';
import '../styles/history-refinements.css';

function versionLabel(version: Version, titles: ReadonlyMap<string, string>) {
  const date = versionDate(version.created, version.automatic);
  const title = version.automatic && version.scope && titles.get(version.scope);
  const name = version.automatic ? t('Sauvegarde automatique') : version.name;
  return title ? `${date} · ${title} · ${name}` : `${name} · ${date}`;
}
export function History(p: HistoryProps) {
  const {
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
  } = useHistory(p);
  // The version index only carries the scope ID. Resolve its current title without loading snapshots.
  const scopeTitles = useMemo(
    () => new Map(p.project.sections.map((section) => [section.id, section.title])),
    [p.project.sections],
  );
  const alignmentContext = useMemo(
    () => ({}),
    [p.project.path, leftId, rightId, selected?.id, rows, view, tab],
  );
  const canAlign =
    showComparison &&
    !!selected?.left && !!selected.right && !loading && !error && !incompatible && !busy;
  const alignment = usePhraseAlignment(diffRef, alignmentContext, canAlign);
  const tabList = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const list = tabList.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !active) return;
    const place = () => positionHighlight(list, active);
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(place);
    observer.observe(list);
    for (const child of list.children) observer.observe(child);
    return () => observer.disconnect();
  }, [tab]);
  function cancelRestore() {
    if (busy) return;
    setConfirm(null);
    setRestoreError('');
  }
  const changedTrials = metadata.includes(t('Reformulations modifiées'));
  const tabs = [
    { value: 'changes', icon: Columns2, label: t('Modifications') },
    { value: 'history', icon: HistoryIcon, label: t('Historique') },
    { value: 'variants', icon: GitBranch, label: t('Variantes') },
  ] as const;
  return (
    <section className="history-editor" aria-label={t('Versions du texte')} data-view={view}>
      {p.toolsHost &&
        createPortal(
          <HistoryTools
            p={p}
            busy={busy}
            setCreating={setCreating}
            onlyChanged={onlyChanged}
            setOnlyChanged={setOnlyChanged}
            loading={loading || !!error || loaded.left?.id !== leftId}
            loaded={loaded}
            setConfirm={setConfirm}
          />,
          p.toolsHost,
        )}
      {confirm && confirm === loaded.left && confirm.id === leftId && (
        <Dialog modal title={t('Restaurer cette version ?')} onClose={cancelRestore}>
          <div className="history-confirm">
            <strong>{confirm.automatic ? t('Sauvegarde automatique') : confirm.name}</strong>
            <time dateTime={confirm.created}>{versionDate(confirm.created, true)}</time>
            <p className="restore-scope">
              {confirm.scope
                ? t('Section et ses scènes') + ' · ' +
                  (confirm.sections.find((s) => s.id === confirm.scope)?.title ||
                   scopeTitles.get(confirm.scope) || t('Sans titre'))
                : t('Tout le projet') + ' · ' + p.project.name}
            </p>
            <p>{t('Une version de l’état actuel sera conservée avant la restauration.')}</p>
            {restoreError && <p role="alert" className="error-text">{localizeMessage(restoreError)}</p>}
            <div className="dialog-actions">
              <button autoFocus disabled={busy} onClick={cancelRestore}>{t('Annuler')}</button>
              <button className="primary" disabled={busy || loading} onClick={() => void restore()}>
                {busy ? t('Restauration en cours…') : t('Confirmer la restauration')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
      <WorkspacePageHeading
        title={t('Versions')}
        subtitle={p.project.name}
        onClose={p.onClose}
        actions={
          <button
            className="history-create-toggle"
            disabled={busy}
            onClick={() => {
              setPromoting(null);
              setCreating(true);
            }}
          >
            <Plus size={13} aria-hidden="true" />
            {t('Nommer une version')}
          </button>
        }
      />
      <nav ref={tabList} className="history-tabs" aria-label={t('Parcourir les versions')}>
        {tabs.map(({ value, icon: Icon, label }) => (
          <button
            key={value}
            aria-current={tab === value ? 'page' : undefined}
            disabled={busy}
            onClick={() => setTab(value)}
          >
            <Icon size={14} aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>
      {error && (
        <p className="workspace-error" role="alert">
          {localizeMessage(error)}
        </p>
      )}
      <div className="history-capture">
        {' '}
        {creating && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void capture();
            }}
          >
            <label>
              {t('Nom')}
              <input
                required
                autoFocus
                placeholder={t('Avant révision, autre début…')}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {!promoting && (
              <label>
                {t('Portée')}
                <select value={scope} onChange={(e) => setScope(e.target.value)}>
                  <option value="project">{t('Tout le projet')}</option>
                  {p.active && (
                    <option value="section">{t('Section actuelle et ses scènes')}</option>
                  )}
                </select>
              </label>
            )}
            <button className="history-save" disabled={busy || !name.trim()}>
              <Plus size={14} />
              {t('Conserver')}
            </button>
            <button
              type="button"
              className="history-create-cancel"
              onClick={() => {
                setCreating(false);
                setPromoting(null);
              }}
            >
              {t('Annuler')}
            </button>
          </form>
        )}
      </div>
      {tab === 'history' && (
        <VersionTimeline
          versions={versions}
          scopeTitles={scopeTitles}
          busy={busy}
          onCompare={(v) => {
            setLeftId(v.id);
            setRightId('current');
            setTab('changes');
          }}
          onName={(v) => {
            setPromoting(v);
            setName('');
            setCreating(true);
          }}
          onFork={(v) => {
            setOrigin(v);
            setTab('variants');
          }}
        />
      )}
      {tab === 'history' && moreVersions && versions.length >= 50 && (
        <button
          disabled={loadingMore}
          onClick={async () => {
            setLoadingMore(true);
            try {
              const page = await request('versions', { offset: versions.length });
              setVersions((old) => [
                ...old,
                ...page.filter((v) => !old.some((a) => a.id === v.id)),
              ]);
              setMoreVersions(page.length === 50);
            } catch (e) {
              setError(String(e));
            } finally {
              setLoadingMore(false);
            }
          }}
        >
          {t('Charger les versions précédentes')}
        </button>
      )}
      {tab === 'variants' && (
        <Variants
          project={p.project}
          state={history}
          busy={busy}
          flush={p.checkpoint ?? p.flush}
          onSwitch={(id) => switchBranch(id, true)}
          onWrite={p.onClose}
          onBusyChange={setBusy}
          onChanged={changed}
          fromVersion={origin}
          onClearOrigin={() => setOrigin(null)}
        />
      )}
      <div className="history-workspace" hidden={tab !== 'changes'}>
        {(versions.length > 0 || loaded.left) && visible.length > 1 && (
          <nav className="history-text-list" aria-label={t('Textes de la comparaison')}>
            {visible.map((entry) => (
              <button
                key={entry.id}
                aria-current={entry.id === selected?.id ? 'page' : undefined}
                onClick={() => {
                  setScene(entry.id);
                  if (p.project.sections.some((s) => s.id === entry.id))
                    p.onSelectText?.(entry.id);
                }}
              >
                <span>{entry.title}</span>
                {entry.changed && (
                  <small>
                    {!entry.left ? t('Ajouté') : !entry.right ? t('Retiré') : t('Modifié')}
                  </small>
                )}
              </button>
            ))}
          </nav>
        )}
        <section
          className="history-comparison"
          aria-label={t('Comparaison des versions')}
          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
          onKeyDown={(event) => {
            if (
              loading || error || incompatible || !changes.length || event.defaultPrevented ||
              !event.altKey || event.shiftKey || event.metaKey || event.ctrlKey ||
              event.nativeEvent.isComposing || !['ArrowUp', 'ArrowDown'].includes(event.key) ||
              (event.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')
            ) return;
            event.preventDefault();
            event.stopPropagation();
            nextChange(event.key === 'ArrowUp' ? -1 : 1);
          }}
        >
          {!loading && !versions.length && !loaded.left && !error ? (
            <div className="history-first-version">
              <h2>{t('Aucune version enregistrée')}</h2>
              <p>
                {t(
                  'Les versions automatiques apparaîtront au fil de l’écriture. Vous pouvez aussi nommer une première étape.',
                )}
              </p>
              <button onClick={() => setCreating(true)}>
                <Plus size={14} /> {t('Conserver la première version')}
              </button>
            </div>
          ) : (
            <>
              <div className="history-controls">
                <label>
                  <span>{t('Version de référence')}</span>
                  <select
                    aria-label={t('Version de référence')}
                    value={leftId}
                    disabled={busy || !leftId}
                    onChange={(e) => setLeftId(e.target.value)}
                  >
                    <option value="current">{t('Texte actuel')}</option>
                    {comparisonVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {versionLabel(v, scopeTitles)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>{t('Comparer avec')}</span>
                  <select
                    aria-label={t('Version comparée')}
                    value={rightId}
                    disabled={busy}
                    onChange={(e) => setRightId(e.target.value)}
                  >
                    <option value="current">{t('Texte actuel')}</option>
                    {comparisonVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {versionLabel(v, scopeTitles)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {moreVersions && versions.length >= 50 && (
                <button
                  disabled={loadingMore}
                  onClick={async () => {
                    setLoadingMore(true);
                    try {
                      const page = await request('versions', {
                        offset: versions.length,
                      });
                      setVersions((old) => [
                        ...old,
                        ...page.filter((v) => !old.some((item) => item.id === v.id)),
                      ]);
                      setMoreVersions(page.length === 50);
                    } catch (e) {
                      setError(String(e));
                    } finally {
                      setLoadingMore(false);
                    }
                  }}
                >
                  {t('Charger les versions précédentes')}
                </button>
              )}
              {selected && (
                <div className="history-diff-summary">
                  <div className="history-diff-identity">
                    <select
                      className="history-scene-title"
                      aria-label={t('Texte comparé')}
                      value={selected?.id ?? ''}
                      onChange={(e) => {
                        setScene(e.target.value);
                        if (p.project.sections.some((s) => s.id === e.target.value))
                          p.onSelectText?.(e.target.value);
                      }}
                    >
                      {visible.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.title}
                          {!e.left ? t(' · Ajouté') : !e.right ? t(' · Retiré') : ''}
                        </option>
                      ))}
                    </select>
                    {!identicalText && (
                      <>
                        <span className="diff-stat-add">{t('+{0} mots', { 0: added })}</span>
                        <span className="diff-stat-remove">{t('−{0} mots', { 0: removed })}</span>
                      </>
                    )}
                  </div>
                  {showComparison && (
                    <div className="history-diff-tools">
                      <div
                        className="history-view-switch"
                        role="group"
                        aria-label={t('Affichage de la comparaison')}
                      >
                        <button
                          type="button"
                          aria-pressed={view === 'source'}
                          onClick={() => setView('source')}
                        >
                          {t('Source')}
                        </button>
                        <button
                          type="button"
                          aria-pressed={view === 'reading'}
                          onClick={() => setView('reading')}
                        >
                          {t('Lecture')}
                        </button>
                      </div>
                      <div className="history-align-tool">
                        <button
                          type="button"
                          className="history-align"
                          disabled={!canAlign}
                          onPointerDown={(event) => event.preventDefault()}
                          onClick={alignment.align}
                        >
                          {t('Aligner ici')}
                        </button>
                        <span className="history-align-feedback" role="status">
                          {alignment.notice}
                        </span>
                      </div>
                      {!identicalText && (
                        <div
                          className="history-inline-navigation"
                          role="group"
                          aria-label={t('Parcourir les modifications')}
                        >
                          <span className="history-change-count" aria-live="polite">
                            {loading
                              ? t('Chargement…')
                              : changeIndex < 0
                                ? t('{0} passage{1} modifié{2}', {
                                    0: changes.length,
                                    1: changes.length > 1 ? 's' : '',
                                    2: changes.length > 1 ? 's' : '',
                                  })
                                : `${changeIndex + 1} / ${changes.length}`}
                          </span>
                          <button
                            type="button"
                            disabled={loading || !!error || !!incompatible || !changes.length}
                            aria-label={t('Modification précédente')}
                            data-tooltip={t('Modification précédente') + ' · ' + shortcutLabel('Alt+ArrowUp')}
                            onClick={() => nextChange(-1)}
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={loading || !!error || !!incompatible || !changes.length}
                            aria-label={t('Modification suivante')}
                            data-tooltip={t('Modification suivante') + ' · ' + shortcutLabel('Alt+ArrowDown')}
                            onClick={() => nextChange(1)}
                          >
                            <ArrowDown size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {loading ? (
                <p className="history-empty" role="status">
                  {t('Chargement des versions…')}
                </p>
              ) : incompatible ? (
                <p className="history-empty">
                  {t(
                    'Ces versions concernent des sections différentes. Comparez chacune avec le texte actuel.',
                  )}
                </p>
              ) : error ? null : !selected ? (
                <p className="history-empty" role="status">{t('Aucun texte dans cette sélection.')}</p>
              ) : (
                <>
                  {metadata.length > 0 && (
                    <p className="history-metadata">{metadata.join(' · ')}</p>
                  )}
                  <ComparisonFormulations left={selected.left} right={selected.right}
                    leftName={loaded.left?.name ?? t('Texte actuel')}
                    rightName={loaded.right?.name ?? t('Texte actuel')} />
                  {identicalText && (
                    <div className="history-identical">
                      <p role="status">
                        <CheckCircle2 size={19} aria-hidden="true" />
                        {changedTrials
                          ? t('Texte inchangé · Les essais de formulation diffèrent')
                          : metadata.length
                          ? t('Aucune différence dans le texte')
                          : t('Aucune différence')}
                      </p>
                      <button
                        type="button"
                        aria-expanded={showComparison}
                        onClick={() => setShowIdentical(!showComparison)}
                      >
                        <Columns2 size={15} aria-hidden="true" />
                        {showComparison
                          ? t('Masquer les deux textes')
                          : t('Voir les textes côte à côte')}
                      </button>
                    </div>
                  )}
                  {showComparison && (
                    <div
                      className="history-diff-scroll"
                      data-identical={identicalText || undefined}
                      ref={diffRef}
                      tabIndex={0}
                      aria-label={t('Passages comparés')}
                    >
                      {!rows.length && identicalText && (
                        <p className="history-empty">{t('Ce texte est vide dans les deux versions.')}</p>
                      )}
                      <ComparisonRows
                        rows={rows}
                        reading={view === 'reading'}
                        currentChange={changes[changeIndex]}
                        canApply={rightId === 'current' && !!selected?.right}
                        busy={busy}
                        apply={apply}
                        group={alignment.group}
                        alignedRow={alignment.alignedRow}
                      />
                    </div>
                  )}
                  {!identicalText && (
                    <footer className="history-legend">
                      {rightId === 'current'
                        ? t(
                            'Les reprises de passages modifient le texte actuel. Une version est conservée avant chaque reprise.',
                          )
                        : t(
                            'Comparaison de deux instantanés. Choisissez « Texte actuel » à droite pour reprendre un passage.',
                          )}
                    </footer>
                  )}
                </>
              )}
            </>
          )}
        </section>
      </div>
    </section>
  );
}
