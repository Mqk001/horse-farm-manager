import { displayCost } from '@/lib/completion-details';
import { DismissalUndoNotice } from '@/components/DismissalUndoNotice';
import { InteriorHeader } from '@/components/InteriorHeader';
import { OptimisticTaskRow, OptimisticTasksProvider } from '@/components/OptimisticTaskRow';
import Link from 'next/link';
import { CareTaskForm } from '@/components/CareTaskForm';
import { ScheduleCareDialog } from '@/components/ScheduleCareDialog';
import { createFarmTask, assignFarmTask, completeFarmTask, dismissCompletedTask, restoreDismissedTask } from './actions';
import { assignCareItem } from '@/app/(workspace)/care/actions';
import { displayDate, careStatus } from '@/lib/care-dates';
import { requireFarm } from '@/lib/farm-access';
import { prisma } from '@/lib/prisma';
import { MemberControls } from './MemberControls';
import { teamRevision } from '@/lib/team-revision';
import { TeamRefresh } from './TeamRefresh';
import TeamForm from './TeamForm';
import { Users } from 'lucide-react';

async function assignExistingTask(data: FormData) {
  'use server';
  const value = data.get('id')?.toString() ?? '';
  const [kind, id] = value.split(':');
  if (!id || !['farm', 'care'].includes(kind)) throw new Error('Select a task.');
  data.set('id', id);
  if (kind === 'farm') await assignFarmTask(data);
  else await assignCareItem(data);
}

export default async function TeamPage() {
  const { membership, farmId } = await requireFarm();
  if (!['MANAGER', 'SUPER_ADMIN'].includes(membership.role)) return (
    <main className="page-shell">
      <InteriorHeader title="Your team" description="Only farm managers can invite team members." icon={<Users className="h-5 w-5" />} />
    </main>
  );

  const [members, horses, tasks, farmTasks, recentTasks, completedCare, revision] = await Promise.all([
    prisma.farmMember.findMany({
      where: { farmId, status: 'ACTIVE' },
      select: { id: true, userId: true, role: true, user: { select: { name: true, email: true } } },
      orderBy: { joinedAt: 'asc' },
    }),
    prisma.horse.findMany({ where: { farmId, status: { not: 'RETIRED' } }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.vetItem.findMany({ where: { horse: { farmId }, nextDueDate: { not: null } }, include: { horse: { select: { name: true } } }, orderBy: [{ nextDueDate: 'asc' }, { itemName: 'asc' }] }),
    prisma.farmTask.findMany({ where: { farmId, completedAt: null }, orderBy: [{ createdAt: 'desc' }] }),
    prisma.farmTask.findMany({ where: { farmId, completedAt: { not: null }, dismissedAt: null }, orderBy: { completedAt: 'desc' } }),
    prisma.careCompletion.findMany({ where: { horse: { farmId }, dismissedAt: null }, include: { horse: { select: { name: true } } }, orderBy: { completedAt: 'desc' } }),
    teamRevision(farmId),
  ]);
  const tasksByMember = new Map<string, typeof tasks>();
  for (const task of tasks) {
    const key = task.assignedMemberId ?? '';
    tasksByMember.set(key, [...(tasksByMember.get(key) ?? []), task]);
  }


  return <>
    <OptimisticTasksProvider farmId={farmId}><main className="page-shell">
      <InteriorHeader title="Your team" description="Assign work and see who’s doing what." icon={<Users className="h-5 w-5" />} />
      <TeamRefresh revision={revision} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
      <section aria-labelledby="team-tasks-heading" className="premium-card min-w-0 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 id="team-tasks-heading" className="font-display text-2xl">Team tasks</h2><p className="mt-1 text-sm text-muted">Write a farm task or assign scheduled horse care.</p></div><ScheduleCareDialog horses={horses} members={members} /></div>
        <CareTaskForm action={createFarmTask} className="reinwell-form mt-4 grid gap-3 rounded-xl border border-line bg-control/55 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="sm:col-span-2">New task<input name="title" required maxLength={300} placeholder="e.g. Clean the tack room" /></label>
          <label className="min-w-0">Assign to<select name="assignedMemberId" required defaultValue=""><option value="" disabled>Select a teammate</option>{members.map(member => <option key={member.id} value={member.id}>{member.user.name || member.user.email}</option>)}</select></label>
          <div className="flex items-end"><button className="button-primary min-h-[3.25rem]">Create task</button></div>
          <details className="sm:col-span-2"><summary className="cursor-pointer text-xs font-semibold text-muted">Add a due date (optional)</summary><label className="mt-2 block max-w-xs">Due date<input name="dueDate" type="date" /></label></details>
        </CareTaskForm>
        <details className="mt-4 border-t border-line pt-3"><summary className="cursor-pointer text-sm font-semibold text-gold">Assign an existing task or horse care</summary>
        {tasks.length || farmTasks.length ? <CareTaskForm action={assignExistingTask} className="reinwell-form mt-3 flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1">Existing task<select name="id" required defaultValue=""><option value="" disabled>Select a task</option>{farmTasks.map(task => <option key={task.id} value={`farm:${task.id}`}>{task.title} · Farm task</option>)}{tasks.map(task => <option key={task.id} value={`care:${task.id}`}>{task.horse.name} · {task.itemName} · {displayDate(task.nextDueDate!)} · {members.find(member => member.id === task.assignedMemberId)?.user.name ?? (task.assignedMemberId ? 'Assigned' : 'Unassigned')}</option>)}</select></label>
          <label className="min-w-0 flex-1">Assign to<select name="assignedMemberId" required defaultValue=""><option value="" disabled>Select a teammate</option>{members.map(member => <option key={member.id} value={member.id}>{member.user.name || member.user.email}</option>)}</select></label>
          <button className="button-primary">Assign task</button>
        </CareTaskForm> : <p className="mt-6 text-sm text-muted">No scheduled care yet. Schedule care above to create your first team task.</p>}
        <p className="mt-4 text-xs text-muted">{(tasksByMember.get('') ?? []).length} unassigned · <Link href="/care?assigned=unassigned" className="font-semibold underline">Review unassigned care</Link> · Due dates use UTC.</p>
        </details>
      </section>
    <div className="min-w-0 space-y-4">
    <section className="premium-card min-w-0 rounded-2xl p-4 sm:p-6" aria-labelledby="farm-members-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="farm-members-heading" className="font-display text-2xl">Farm members ({members.length})</h2>
        <a href="/team" className="text-sm underline">Refresh members</a>
      </div>
      <p className="mb-3 text-sm text-muted">Active members of {membership.farm.name}. Teammates appear here after accepting their invitation.</p>
      <ul className="divide-y divide-line">
        {members.map(member => <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div className="min-w-0 flex-1"><p className="font-medium text-ink">{member.user.name || member.user.email}</p><p className="break-all text-sm text-muted">{member.user.email}</p></div>
          <span className="shrink-0 rounded-full bg-control px-3 py-1 text-sm text-ink">{member.role === 'SUPER_ADMIN' ? 'Owner' : member.role === 'MANAGER' ? 'Manager' : 'Staff'}</span>
          <details className="w-full rounded-2xl bg-control p-3">
            <summary className="cursor-pointer text-sm font-semibold">Assigned work ({(tasksByMember.get(member.id) ?? []).length + farmTasks.filter(task => task.assignedMemberId === member.id).length})</summary>
            {(tasksByMember.get(member.id) ?? []).length ? <ul className="mt-3 space-y-3">{(tasksByMember.get(member.id) ?? []).map(task => <OptimisticTaskRow as="li" taskKey={`care:${task.id}:${task.nextDueDate!.toISOString()}`} key={task.id} label={`${task.horse.name} · ${task.itemName}`} className="grid gap-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div><Link href={`/care?horseId=${task.horseId}`} className="font-medium underline">{task.horse.name} · {task.itemName}</Link><p className={`mt-1 text-xs ${careStatus(task.nextDueDate!) === 'overdue' ? 'text-danger' : 'text-muted'}`}>{task.lastDoneDate ? 'Next scheduled · ' : careStatus(task.nextDueDate!) === 'overdue' ? 'Overdue · ' : 'Due '}{displayDate(task.nextDueDate!)}</p></div><CareTaskForm action={assignCareItem} optimistic="unassign"><input type="hidden" name="id" value={task.id} /><input type="hidden" name="assignedMemberId" value="" /><button className="button-secondary text-xs" aria-label={`Unassign ${task.itemName} from ${member.user.name || member.user.email}`}>Unassign</button></CareTaskForm></OptimisticTaskRow>)}</ul> : <p className="mt-2 text-xs text-muted">No horse care assigned.</p>}
            <ul className="mt-2 space-y-2">{farmTasks.filter(task => task.assignedMemberId === member.id).map(task => <OptimisticTaskRow as="li" taskKey={`farm:${task.id}`} key={task.id} label={task.title} className="grid gap-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div><p className="font-medium">{task.title}</p><p className="text-xs text-muted">{task.dueDate ? `Due ${displayDate(task.dueDate)}` : 'No due date'}</p></div><div className="flex flex-wrap gap-2 sm:justify-end"><CareTaskForm action={completeFarmTask} optimistic="complete"><input type="hidden" name="id" value={task.id} /><button className="button-primary text-xs">Complete</button></CareTaskForm><CareTaskForm action={assignFarmTask} optimistic="unassign"><input type="hidden" name="id" value={task.id} /><input type="hidden" name="assignedMemberId" value="" /><button className="button-secondary text-xs">Unassign</button></CareTaskForm></div></OptimisticTaskRow>)}</ul>
          </details>
          {member.userId === membership.userId ? <p className="w-full text-xs text-muted">Your account · ask another manager to change your access.</p> : member.role === 'SUPER_ADMIN' ? <p className="w-full text-xs text-muted">Owner access is protected.</p> : <MemberControls key={`${member.id}-${member.role}`} memberId={member.id} name={member.user.name || member.user.email} role={member.role} />}
        </li>)}
      </ul>
    </section>
    <details className="premium-card rounded-2xl p-4 sm:p-5">
      <summary className="cursor-pointer text-sm font-semibold text-gold">Invite a teammate</summary>
      <TeamForm />
    </details>
    </div>
    </div>
    {farmTasks.some(task => !task.assignedMemberId) && <section className="premium-card mt-5 rounded-2xl p-4"><h2 className="font-display text-xl">Unassigned farm tasks</h2>{farmTasks.filter(task => !task.assignedMemberId).map(task => <p key={task.id} className="mt-2 text-sm">{task.title}</p>)}</section>}
    <section id="completed-work" aria-label="Completed work" className="premium-card mt-4 scroll-mt-20 rounded-2xl p-4 sm:p-6">
      <h2 className="font-display text-2xl">Completed work ({recentTasks.length + completedCare.length})</h2>
      <p className="mt-1 text-sm text-muted">Review completed work, then dismiss it from this list. Recorded history is kept.</p>
      {recentTasks.length + completedCare.length === 0 ? <p className="mt-4 text-sm text-muted">No completed work waiting for review.</p> : <ul className="mt-4 divide-y divide-line">{[
        ...recentTasks.map(task => ({ id: task.id, kind: 'farm', title: task.title, by: task.completedByName, date: task.completedAt!, notes: null, product: null, cost: '' })),
        ...completedCare.map(task => ({ id: task.id, kind: 'care', title: `${task.horse.name} · ${task.itemName}`, by: task.completedByName, date: task.completedAt, notes: task.completionNotes, product: task.productUsed, cost: displayCost(task.costCents, task.costCurrency) })),
      ].sort((a, b) => b.date.getTime() - a.date.getTime()).map(task => <OptimisticTaskRow as="li" taskKey={`review:${task.kind}:${task.id}`} label={task.title} key={`${task.kind}-${task.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold">{task.title} <span className="ml-2 rounded-full bg-success-soft px-2 py-1 text-xs text-gold">Completed</span></p><p className="mt-1 text-xs text-muted">{task.by || 'Recorded completion'} · {displayDate(task.date)}</p>{(task.notes || task.product || task.cost) && <details className="mt-2 text-xs"><summary className="cursor-pointer font-semibold">Completion details</summary>{task.product && <p className="mt-2">Product: {task.product}</p>}{task.cost && <p className="mt-2">Cost: {task.cost}</p>}{task.notes && <p className="mt-2 whitespace-pre-wrap break-words">{task.notes}</p>}</details>}</div><CareTaskForm action={dismissCompletedTask} optimistic="dismiss" dismissalUndo={{ scope: `${membership.userId}:${membership.farmId}`, id: task.id, kind: task.kind as 'farm' | 'care', title: task.title }}><input type="hidden" name="id" value={task.id} /><input type="hidden" name="kind" value={task.kind} /><button className="button-secondary" aria-label={`Dismiss ${task.title}`}>Dismiss</button></CareTaskForm></OptimisticTaskRow>)}</ul>}
    </section>
      <DismissalUndoNotice scope={`${membership.userId}:${membership.farmId}`} action={restoreDismissedTask} />
    </main></OptimisticTasksProvider>
  </>;
}
