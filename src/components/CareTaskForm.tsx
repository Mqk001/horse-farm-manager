'use client';
import { rememberDismissalUndo, dismissalUndoKey, type DismissalUndo } from '@/lib/dismissal-undo';
import { validateFormData, PayloadError } from '@/lib/request-limits';
import { completionDetails as parseCompletionDetails } from '@/lib/completion-details';
import { CompletionDetailsFields } from './CompletionDetailsFields';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';

import { useOptimisticTask, useOptimisticTaskPending, type OptimisticTaskChange } from './OptimisticTaskRow';

type CompletionTask = NonNullable<ReturnType<typeof useOptimisticTask>>;
type CompletionAttempt = NonNullable<ReturnType<CompletionTask['readAttempt']>>;
type CompletionReply = { completed?: boolean; status?: string; error?: string };
const completionEndpoint = '/api/tasks/complete';

async function completionRequest(url: string, options: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, cache: 'no-store', signal: controller.signal });
    const result = await response.json().catch(() => null) as CompletionReply | null;
    return { response, result };
  } finally { clearTimeout(timeout); }
}

export function CareTaskForm({ action, children, className, optimistic, dismissalUndo, clearDismissalUndoScope, completionDetails = false }: { action: (data: FormData) => Promise<void>; children: ReactNode; className?: string; optimistic?: OptimisticTaskChange; dismissalUndo?: DismissalUndo; clearDismissalUndoScope?: string; completionDetails?: boolean }) {
  const pagePending = useOptimisticTaskPending();
  const task = useOptimisticTask();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  function finishCompletion(task: CompletionTask) {
    task.writeAttempt();
    task.commit();
  }

  async function verifyCompletion(task: CompletionTask, attempt: CompletionAttempt) {
    const target = task.target!;
    task.setVerifying();
    const query = new URLSearchParams({
      kind: target.kind, farmId: target.farmId, id: target.id, requestId: attempt.requestId,
      ...(target.expectedDueDate ? { expectedDueDate: target.expectedDueDate } : {}),
    });
    let message = 'Could not verify this completion. Check its status again before retrying.';
    try {
      const { response, result } = await completionRequest(`${completionEndpoint}?${query}`, {}, 8000);
      if (response.ok && result?.status === 'completed') {
        finishCompletion(task);
        return;
      }
      if (response.ok && result?.status === 'retryable') {
        task.writeAttempt({ ...attempt, verifiedAbsent: true });
        task.rollback();
        setError('Previous view restored. The completion has not been recorded yet. You can retry.');
        return;
      }
      if (result?.error) message = result.error;
    } catch {}
    task.setUncertain();
    setError(message);
  }

  async function submitCompletion(data: FormData) {
    if (!task?.target) throw new Error('Refresh the page to load this task before completing it.');
    const target = task.target;
    const existing = task.readAttempt();
    if (existing && !existing.verifiedAbsent) {
      if (task.begin('complete', 'verifying')) await verifyCompletion(task, existing);
      return;
    }

    const fields = existing?.fields ?? {
      ...Object.fromEntries(Array.from(data, ([name, value]) => [name, String(value)])),
      id: target.id,
      ...(target.expectedDueDate ? { expectedDueDate: target.expectedDueDate } : {}),
    };
    const attempt = { requestId: existing?.requestId ?? crypto.randomUUID(), fields };
    if (!task.begin('complete')) return;
    task.writeAttempt(attempt);
    try {
      const { response, result } = await completionRequest(completionEndpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: target.kind, farmId: target.farmId, requestId: attempt.requestId, fields }),
      }, 15000);
      if (response.ok && result?.completed === true) {
        finishCompletion(task);
        return;
      }
      if (!existing && response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
        task.writeAttempt();
        task.rollback();
        setError(result?.error || 'Could not save the completion. Refresh the task and try again.');
        return;
      }
    } catch {}
    await verifyCompletion(task, attempt);
  }

  async function checkStatus() {
    if (inFlight.current || !task?.target) return;
    const attempt = task.readAttempt();
    if (!attempt) {
      setError('Refresh this page to see the current task.');
      return;
    }
    if (!task.begin('complete', 'verifying')) return;
    inFlight.current = true;
    setPending(true);
    setError('');
    try { await verifyCompletion(task, attempt); }
    finally {
      setPending(false);
      inFlight.current = false;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || pagePending) return;
    const data = new FormData(event.currentTarget);
    try {
      validateFormData(data);
      if (completionDetails) {
        try { parseCompletionDetails(data); }
        catch { setError('Check the completion notes, product, and cost. Cost must be nonnegative with at most two decimal places.'); return; }
      }
      if (optimistic && optimistic !== 'complete' && task && !task.begin(optimistic)) return;
      inFlight.current = true;
      setPending(true); setError('');
      if (optimistic === 'complete') {
        await submitCompletion(data);
        return;
      }
      await action(data);
      if (dismissalUndo) rememberDismissalUndo(dismissalUndo);
      if (clearDismissalUndoScope) { try { sessionStorage.removeItem(dismissalUndoKey(clearDismissalUndoScope)); } catch {} }
      // Retain the current filters while showing the persisted task state.
      window.location.reload();
    } catch (error) {
      if (optimistic !== 'complete') task?.rollback();
      setError(error instanceof PayloadError ? error.message : optimistic === 'complete' && error instanceof Error ? error.message : optimistic ? 'Could not confirm this change. Previous view restored. Refresh before trying again.' : 'Could not save this task. Refresh and try again.');
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }
  return <form action={action} onSubmit={submit} className={className} data-task-pending={pending ? 'true' : undefined}>
    <fieldset disabled={pending || pagePending} className="contents">{children}{completionDetails && <CompletionDetailsFields />}</fieldset>
    {optimistic === 'complete' && task?.phase === 'uncertain' && <button type="button" className="button-secondary text-xs" onClick={checkStatus} disabled={pending}>Check completion status</button>}
    {pending && <p role="status" className="text-xs text-muted">Saving…</p>}
    {error && <p role="alert" className="form-error text-xs">{error}</p>}
  </form>;
}
