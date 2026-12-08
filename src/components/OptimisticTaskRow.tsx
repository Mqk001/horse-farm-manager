'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { useRouter } from 'next/navigation';

export type OptimisticTaskChange = 'complete' | 'dismiss' | 'unassign';
type TaskState = {
  change: OptimisticTaskChange;
  phase: 'saving' | 'verifying' | 'uncertain' | 'saved';
  saved?: boolean;
};
type CompletionAttempt = { requestId: string; verifiedAbsent?: boolean; fields?: Record<string, string> };
const completionStoragePrefix = (farmId: string) => `reinwell:completion:${farmId}:`;
// Keep this coordinator above route content: an API save may finish after the
// user has navigated away. Refresh the current route and invalidate prefetched
// views only after every in-flight completion has settled.
const ReconciliationContext = createContext<((key: string) => ((saved: boolean) => void) | null) | null>(null);
export function TaskReconciliationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const active = useRef(new Set<string>());
  const dirty = useRef(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (active.current.size || !dirty.current) return;
    const timer = window.setTimeout(() => {
      if (active.current.size || !dirty.current) return;
      dirty.current = false;
      router.refresh();
    }, 100);
    return () => window.clearTimeout(timer);
  }, [revision, router]);
  const begin = useCallback((key: string) => {
    if (active.current.has(key)) return null;
    active.current.add(key);
    let settled = false;
    return (saved: boolean) => {
      if (settled) return;
      settled = true;
      active.current.delete(key);
      dirty.current ||= saved;
      setRevision(value => value + 1);
    };
  }, []);
  return <ReconciliationContext.Provider value={begin}>{children}</ReconciliationContext.Provider>;
}
type TaskStates = Readonly<Record<string, TaskState>>;
const emptyStates: TaskStates = {};
const noStates = () => emptyStates;
const noSubscription = () => () => {};

function createTaskStateStore() {
  let states = emptyStates;
  const subscribers = new Set<() => void>();
  return {
    snapshot: () => states,
    subscribe(subscriber: () => void) {
      subscribers.add(subscriber);
      return () => { subscribers.delete(subscriber); };
    },
    update(update: (current: TaskStates) => TaskStates) {
      states = update(states);
      for (const subscriber of subscribers) subscriber();
    },
  };
}

type PageTasks = {
  farmId: string;
  stateStore: ReturnType<typeof createTaskStateStore>;
  begin: (key: string, change: OptimisticTaskChange, phase?: 'saving' | 'verifying') => boolean;
  settle: (key: string, phase: 'saved' | 'uncertain' | 'rollback') => void;
  setVerifying: (key: string) => void;
  readAttempt: (key: string) => CompletionAttempt | undefined;
  writeAttempt: (key: string, attempt?: CompletionAttempt) => void;
};
const PageContext = createContext<PageTasks | null>(null);

export function useOptimisticTaskStates(): TaskStates {
  const store = useContext(PageContext)?.stateStore;
  // A streamed map may hydrate after an already-active form changes task state.
  return useSyncExternalStore(store?.subscribe ?? noSubscription, store?.snapshot ?? noStates, noStates);
}

export function OptimisticTasksProvider({ children, farmId }: { children: ReactNode; farmId: string }) {
  return <FarmTaskScope key={farmId} farmId={farmId}>{children}</FarmTaskScope>;
}

function FarmTaskScope({ children, farmId }: { children: ReactNode; farmId: string }) {
  const reconcile = useContext(ReconciliationContext);
  const completions = useRef(new Map<string, (saved: boolean) => void>());
  const [stateStore] = useState(createTaskStateStore);
  const active = useRef(new Set<string>());
  const saved = useRef(new Set<string>());
  const attempts = useRef(new Map<string, CompletionAttempt>());
  const storagePrefix = completionStoragePrefix(farmId);

  useEffect(() => {
    // Preserve only the request ID across navigation or reload. Completion notes
    // and other form values stay in the mounted page's memory.
    const restored: Record<string, TaskState> = {};
    try {
      for (const storageKey of Object.keys(sessionStorage)) {
        if (!storageKey.startsWith(storagePrefix)) continue;
        const key = storageKey.slice(storagePrefix.length);
        if (key.startsWith('farm:') || key.startsWith('care:')) restored[key] = { change: 'complete', phase: 'uncertain' };
      }
    } catch {}
    if (Object.keys(restored).length) stateStore.update(current => ({ ...restored, ...current }));
  }, [stateStore, storagePrefix]);

  function readAttempt(key: string) {
    const current = attempts.current.get(key);
    if (current) return current;
    try {
      const requestId = sessionStorage.getItem(`${storagePrefix}${key}`);
      return requestId ? { requestId } : undefined;
    } catch { return undefined; }
  }

  function writeAttempt(key: string, attempt?: CompletionAttempt) {
    const storageKey = `${storagePrefix}${key}`;
    if (attempt) {
      attempts.current.set(key, attempt);
      try { sessionStorage.setItem(storageKey, attempt.requestId); } catch {}
    } else {
      attempts.current.delete(key);
      try { sessionStorage.removeItem(storageKey); } catch {}
    }
  }

  function begin(key: string, change: OptimisticTaskChange, phase: 'saving' | 'verifying' = 'saving') {
    if (active.current.has(key) || saved.current.has(key)) return false;
    if (change === 'complete' && reconcile) {
      const finish = reconcile(`${storagePrefix}${key}`);
      if (!finish) return false;
      completions.current.set(key, finish);
    }
    active.current.add(key);
    stateStore.update(current => ({ ...current, [key]: { change, phase } }));
    return true;
  }

  function setVerifying(key: string) {
    stateStore.update(current => ({ ...current, [key]: { change: 'complete', phase: 'verifying' } }));
  }

  function settle(key: string, phase: 'saved' | 'uncertain' | 'rollback') {
    active.current.delete(key);
    completions.current.get(key)?.(phase === 'saved');
    completions.current.delete(key);
    if (phase === 'saved') saved.current.add(key);
    stateStore.update(current => {
      if (phase === 'saved') return { ...current, [key]: { ...current[key], phase, saved: true } };
      if (phase === 'uncertain') return { ...current, [key]: { change: 'complete', phase } };
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  return <PageContext.Provider value={{ farmId, stateStore, begin, settle, setVerifying, readAttempt, writeAttempt }}>{children}</PageContext.Provider>;
}
export function useOptimisticTaskPending() { return Boolean(useContext(Context)?.pending); }

type TaskTarget = { farmId: string; kind: 'care' | 'farm'; id: string; expectedDueDate?: string };
function completionTarget(farmId: string, taskKey: string): TaskTarget | undefined {
  const [kind, id, ...expectedDue] = taskKey.split(':');
  if (kind === 'farm') return { farmId, kind, id };
  if (kind === 'care') return { farmId, kind, id, expectedDueDate: expectedDue.join(':') };
}

type TaskContext = {
  pending: boolean;
  phase?: TaskState['phase'];
  target?: TaskTarget;
  begin: (change: OptimisticTaskChange, phase?: 'saving' | 'verifying') => boolean;
  rollback: () => void;
  commit: () => void;
  setVerifying: () => void;
  setUncertain: () => void;
  readAttempt: () => CompletionAttempt | undefined;
  writeAttempt: (attempt?: CompletionAttempt) => void;
};
const Context = createContext<TaskContext | null>(null);
export function useOptimisticTask() { return useContext(Context); }

export function OptimisticTaskRow({ as: Tag = 'div', taskKey, label, className, children }: { as?: 'div' | 'li' | 'article'; taskKey: string; label: string; className?: string; children: ReactNode }) {
  const page = useContext(PageContext);
  const state = useSyncExternalStore(page?.stateStore.subscribe ?? noSubscription, () => page?.stateStore.snapshot()[taskKey], () => undefined);
  if (!page) throw new Error('Optimistic task rows require a page provider');
  const change = state?.change;
  const busy = state?.phase === 'saving' || state?.phase === 'verifying';
  const feedback = state?.phase === 'verifying' ? 'Checking completion…' : change === 'complete' ? 'Saving completion…' : change === 'dismiss' ? 'Dismissing…' : 'Unassigning…';
  return <Context.Provider value={{
    pending: Boolean(state),
    phase: state?.phase,
    target: completionTarget(page.farmId, taskKey),
    begin: (next, phase) => page.begin(taskKey, next, phase),
    rollback: () => page.settle(taskKey, 'rollback'),
    commit: () => page.settle(taskKey, 'saved'),
    setVerifying: () => page.setVerifying(taskKey),
    setUncertain: () => page.settle(taskKey, 'uncertain'),
    readAttempt: () => page.readAttempt(taskKey),
    writeAttempt: attempt => page.writeAttempt(taskKey, attempt),
  }}>
    <Tag hidden={state?.saved} className={`${className ?? ''}${busy ? ' optimistic-task-pending' : ''}${state?.saved ? ' !hidden' : ''}`} data-optimistic-pending={busy ? 'true' : undefined} aria-busy={busy}>
      {children}
      {busy && <div className="optimistic-task-feedback col-span-full w-full rounded-xl bg-success-soft px-3 py-3 text-sm text-gold" role="status">
        <p className="font-semibold">{label} · {feedback}</p>
      </div>}
    </Tag>
  </Context.Provider>;
}
