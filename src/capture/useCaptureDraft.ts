import { useEffect, useRef, useState } from 'react';
import { request } from '../platform/client';
import { CaptureDraft } from './draft';
import type { CaptureSelection } from '../contracts/inbox';
export function useCaptureDraft() {
  const [draft, setDraft] = useState<CaptureDraft | null>(null),
    [awaitingDraft, setAwaitingDraft] = useState(true),
    [failure, setFailure] = useState<unknown>(null),
    [status, setStatus] = useState('');
  const current = useRef(draft),
    read = useRef(0),
    session = useRef<string | undefined>(undefined),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reload = async () => {
    // A restore can switch the active draft. Keep its predecessor mounted but
    // read-only until the latest read succeeds, including across a failed read.
    const ticket = ++read.current;
    setAwaitingDraft(true);
    try {
      const value = await request('inboxDraft');
      if (ticket !== read.current) return;
      session.current ??= value.sourceSession;
      const next = new CaptureDraft(value, request);
      current.current = next;
      setDraft(next);
      setAwaitingDraft(false);
      setFailure(null);
      setStatus('Enregistré');
    } catch (e) {
      if (ticket === read.current) setFailure(e);
    }
  };
  useEffect(() => {
    void reload();
    return () => {
      read.current++;
      current.current = null;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  const flush = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const source = current.current;
    if (!source) throw Error('Ouverture de la capture en cours. Réessayez.');
    const saving = source.dirty;
    if (saving) setStatus('Enregistrement…');
    try {
      await source.flush();
      if (source.uncertainFinish)
        throw Error('La finalisation doit être confirmée avant de reprendre.');
      // An idle lifecycle flush cannot confirm a failed read after a restore.
      if (!saving || source !== current.current || source.dirty) return;
      setFailure(null);
      setStatus('Enregistré');
    } catch (e) {
      if (source === current.current) setStatus('Enregistrement impossible');
      throw e;
    }
  };
  // Background saves report locally. Closing and filing still await a rejecting flush.
  const saveDraft = async () => {
    const source = current.current;
    if (!source?.dirty) return;
    try {
      await flush();
    } catch (e) {
      if (source === current.current) setFailure(e);
    }
  };
  const change = (text: string, selection: CaptureSelection) => {
    current.current?.edit(text, selection, session.current);
    setStatus('Enregistrement…');
    // A fixed timer, rather than a reset-on-every-keystroke debounce, bounds the delay.
    timer.current ??= setTimeout(saveDraft, 200);
  };
  const finish = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    try {
      if (!current.current) throw Error('Ouverture de la capture en cours. Réessayez.');
      const next = await current.current.finish();
      const buffer = new CaptureDraft(next, request);
      current.current = buffer;
      setDraft(buffer);
      setFailure(null);
      setStatus('Enregistré');
    } catch (e) {
      setStatus('Enregistrement impossible');
      throw e;
    }
  };
  return {
    draft,
    awaitingDraft,
    retry: awaitingDraft ? reload : saveDraft,
    change,
    failure,
    saveDraft,
    flush,
    finish,
    reload,
    setSourceSession: (value: string) => {
      session.current = value;
    },
    status,
    locked: awaitingDraft || !!draft?.uncertainFinish,
  };
}
