import { careWeek, careHref, validCalendarDate } from '@/lib/care-calendar';
import { OptimisticTaskRow, OptimisticTasksProvider } from '@/components/OptimisticTaskRow';
import { CareReminderPreference } from '@/components/CareReminderPreference';
import { InteriorHeader } from '@/components/InteriorHeader';
import { remindersAvailable } from '@/lib/reminder-security';
import { inputDate, displayDate, careStatus } from '@/lib/care-dates';
import { canManageFarm } from '@/lib/permissions';
import { singleParams } from '@/lib/input-validation';
import { requireFarm } from '@/lib/farm-access';
import Link from 'next/link';
import { CareTaskForm } from '@/components/CareTaskForm';
import { ScheduleCareDialog } from '@/components/ScheduleCareDialog';
import { prisma } from '@/lib/prisma';
import { CalendarCheck, CalendarDays, Check } from 'lucide-react';
import { assignCareItem, completeCareItem, rescheduleCareItem } from './actions';

export const dynamic = 'force-dynamic';
type CareItem = Awaited<ReturnType<typeof getCareData>>['items'][number];

async function getCareData(horseId?: string, assigned?: string) {
  const { farmId, membership } = await requireFarm();
  return Promise.all([
    prisma.horse.findMany({ where: { farmId, status: { not: 'RETIRED' } }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    prisma.vetItem.findMany({ where: { horse: { farmId }, nextDueDate: { not: null }, ...(horseId ? { horseId } : {}), ...(assigned === 'mine' ? { assignedMemberId: membership.id } : assigned === 'unassigned' ? { assignedMemberId: null } : {}) }, select: { id: true, horseId: true, itemName: true, itemType: true, nextDueDate: true, intervalDays: true, vetName: true, assignedMemberId: true, horse: { select: { id: true, name: true } }, assignedMember: { select: { status: true, user: { select: { name: true, email: true } } } } }, orderBy: [{ nextDueDate: 'asc' }, { itemName: 'asc' }] }),
    prisma.farmMember.findMany({ where: { farmId, status: 'ACTIVE' }, select: { id: true, user: { select: { name: true, email: true } } }, orderBy: { id: 'asc' } }),
  ]).then(([horses, items, members]) => ({ horses, items, members, membership }));
}

type Member = Awaited<ReturnType<typeof getCareData>>['members'][number];
function CareRow({ item, members, canAssign, compact = false }: { item: CareItem; members: Member[]; canAssign: boolean; compact?: boolean }) {
  const due = item.nextDueDate!;
  const overdue = careStatus(due) === 'overdue';
  const actions = (<div className="mt-2 flex flex-wrap items-center gap-2">
        {canAssign && <details><summary className="button-secondary cursor-pointer text-xs">Assign</summary><CareTaskForm action={assignCareItem} className={compact ? "reinwell-form mt-2 grid min-w-0 gap-2 [&_select]:min-w-0 [&_select]:w-full" : "reinwell-form mt-2 flex flex-wrap gap-2"}><input type="hidden" name="id" value={item.id} /><select aria-label={`Assign ${item.itemName}`} name="assignedMemberId" defaultValue={item.assignedMemberId ?? ''}><option value="">Unassigned</option>{members.map(member => <option key={member.id} value={member.id}>{member.user.name ?? member.user.email}</option>)}</select><button className={compact ? "button-primary !px-2 !py-2 !text-xs" : "button-primary"}>Save assignment</button></CareTaskForm></details>}
        <CareTaskForm action={completeCareItem} optimistic="complete" completionDetails><input type="hidden" name="expectedDueDate" value={due.toISOString()} /><input type="hidden" name="id" value={item.id} /><button aria-label={`Complete ${item.itemName}`} className="flex h-9 items-center gap-2 rounded-xl bg-gold px-3 text-xs font-bold text-gold-ink transition hover:bg-gold/90"><Check className="h-3.5 w-3.5" /> Complete</button></CareTaskForm>
        {canAssign && <details className="relative"><summary className="flex h-9 cursor-pointer list-none items-center rounded-xl border border-line bg-control/60 px-3 text-xs font-bold text-muted">Reschedule</summary><CareTaskForm action={rescheduleCareItem} className={compact ? "reinwell-form mt-2 grid w-full gap-2" : "absolute right-0 z-20 mt-2 flex w-64 gap-2 rounded-2xl border border-line bg-paper p-3 shadow-xl"}><input type="hidden" name="id" value={item.id} /><input aria-label={`New date for ${item.itemName}`} type="date" name="nextDueDate" required defaultValue={inputDate(due)} className={compact ? "min-w-0 !p-1 !text-xs" : "min-w-0 flex-1 rounded-lg border border-line bg-control px-2 text-xs"} /><button className="rounded-lg bg-gold px-3 text-xs font-bold text-gold-ink">Save</button></CareTaskForm></details>}
        </div>);
  return (
    <OptimisticTaskRow taskKey={`care:${item.id}:${item.nextDueDate!.toISOString()}`} as="article" label={`${item.horse.name} · ${item.itemName}`} className={compact ? "break-words rounded-xl border border-line bg-control p-3 shadow-sm" : "group grid gap-4 border-b border-line px-5 py-5 last:border-0 sm:grid-cols-[3.5rem_1fr_auto] sm:items-center sm:px-7"}>
      {!compact && <div className={`flex h-12 w-12 flex-col items-center justify-center rounded-xl ${overdue ? 'bg-danger-soft text-danger' : 'bg-success-soft text-gold'}`}><span className="text-[9px] font-bold uppercase tracking-wider">{due.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</span><span className="font-display text-xl leading-none">{due.getUTCDate()}</span></div>}
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="break-words text-sm font-bold text-ink">{item.itemName}</h3>{overdue && <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-danger">Overdue</span>}</div><p className="mt-1 text-xs text-muted"><Link href={`/horses/${item.horse.id}`} className="font-semibold text-muted hover:text-ink">{item.horse.name}</Link> · {item.itemType.replaceAll('_', ' ').toLowerCase()}{item.intervalDays ? ` · every ${item.intervalDays} days` : ''}</p><p className="mt-1 text-xs text-muted">{item.assignedMember ? item.assignedMember.status === 'ACTIVE' ? `Assigned to ${item.assignedMember.user.name ?? item.assignedMember.user.email}` : 'Assignment needs review: member inactive' : 'Unassigned'}</p>{item.vetName && <p className="mt-1 text-[11px] text-faint">With {item.vetName}</p>}</div>
      {compact ? <details className="mt-3"><summary className="cursor-pointer text-xs font-bold text-gold">Task actions</summary>{actions}</details> : actions}
    </OptimisticTaskRow>
  );
}

function CareSection({ title, note, items, members, canAssign }: { title: string; note: string; items: CareItem[]; members: Member[]; canAssign: boolean }) {
  return (
    <section className="premium-card overflow-hidden rounded-3xl">
      <div className="flex items-center justify-between border-b border-line px-5 py-5 sm:px-7"><div><h2 className="font-display text-2xl">{title}</h2><p className="mt-1 text-xs text-muted">{note}</p></div><span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-control px-2 text-xs font-bold text-muted">{items.length}</span></div>
      {items.length ? items.map(item => <CareRow key={item.id} item={item} members={members} canAssign={canAssign} />) : <div className="flex items-center gap-3 px-7 py-8 text-sm text-faint"><CalendarCheck className="h-5 w-5 text-faint" /> Nothing scheduled here.</div>}
    </section>
  );
}

export default async function CarePage({ searchParams }: { searchParams: Promise<{ horseId?: string; assigned?: string; view?: string; week?: string }> }) {
  const params = singleParams(await searchParams);
  const { horseId, assigned } = params;
  const weekly = params.view === 'week';
  const { horses, items, members, membership } = await getCareData(horseId, assigned);
  const canAssign = canManageFarm(membership.role);
  const now = new Date();
  const scheduled = items.filter(item => item.nextDueDate && (assigned !== 'mine' || item.assignedMemberId === membership.id) && (assigned !== 'unassigned' || !item.assignedMemberId));
  const overdue = scheduled.filter(item => careStatus(item.nextDueDate!, now) === 'overdue');
  const today = scheduled.filter(item => careStatus(item.nextDueDate!, now) === 'today');
  const upcoming = scheduled.filter(item => careStatus(item.nextDueDate!, now) === 'upcoming');
  const week = careWeek(params.week, now);
  const scope = { view: weekly ? 'week' : undefined, week: inputDate(week.start), horseId, assigned };
  const weekItems = scheduled.filter(item => item.nextDueDate! >= week.start && item.nextDueDate! < week.end);
  const weekDays = week.days.map(day => ({ date: day, items: weekItems.filter(item => inputDate(item.nextDueDate!) === inputDate(day)) }));
  const busiest = weekDays.reduce((best, day) => day.items.length > best.items.length ? day : best, weekDays[0]);
  const weekday = (date: Date) => date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const beforeWeek = overdue.filter(item => item.nextDueDate! < week.start).length;
  const workload = new Map<string, { label: string; count: number }>();
  for (const item of weekItems) {
    const member = members.find(member => member.id === item.assignedMemberId);
    const key = member?.id ?? (item.assignedMemberId ? 'inactive' : 'unassigned');
    const label = member ? member.user.name ?? member.user.email : item.assignedMemberId ? 'Assignment needs review' : 'Unassigned';
    const previous = workload.get(key);
    workload.set(key, { label, count: (previous?.count ?? 0) + 1 });
  }
  const selected = horses.find(horse => horse.id === horseId);

  return (
    <OptimisticTasksProvider farmId={membership.farmId}><main className="page-shell">
      <InteriorHeader
        title="Care schedule"
        description="Track due dates, complete care, and assign tasks. Dates use UTC."
        icon={<CalendarDays className="h-5 w-5" />}
        actions={canAssign && <ScheduleCareDialog horses={horses} members={members} selectedHorseId={selected?.id} defaultDueDate={weekly ? inputDate(now >= week.start && now < week.end ? now : week.start) : undefined} />}
      />

      <div className="premium-card mb-5 flex flex-col items-start gap-3 rounded-2xl p-4 lg:flex-row lg:items-end">
        <nav aria-label="Care views" className="inline-flex shrink-0 gap-1 rounded-xl border border-line bg-canvas p-1">
          <a href={careHref({ ...scope, view: undefined })} aria-current={!weekly ? 'page' : undefined} className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors sm:px-4 ${!weekly ? 'bg-gold text-gold-ink' : 'text-muted hover:bg-control'}`}>List</a>
          <a href={careHref({ ...scope, view: 'week' })} aria-current={weekly ? 'page' : undefined} className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors sm:px-4 ${weekly ? 'bg-gold text-gold-ink' : 'text-muted hover:bg-control'}`}>Week calendar</a>
        </nav>
        <form key={`${horseId}:${assigned}:${scope.view}:${scope.week}`} action="/care" className="reinwell-form flex w-full min-w-0 flex-wrap items-end gap-3 border-t border-line pt-3 lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
          {weekly && <><input type="hidden" name="view" value="week" /><input type="hidden" name="week" value={inputDate(week.start)} /></>}
          <label className="min-w-28 flex-1">Horse<select aria-label="Horse" name="horseId" defaultValue={horseId ?? ''}><option value="">All horses</option>{horses.map(horse => <option key={horse.id} value={horse.id}>{horse.name}</option>)}</select></label>
          <label className="min-w-28 flex-1">Task assignments<select aria-label="Task assignments" name="assigned" defaultValue={assigned ?? ''}><option value="">All tasks</option><option value="mine">Assigned to me</option><option value="unassigned">Unassigned</option></select></label>
          <div className="flex flex-wrap gap-2">
            <button className="button-primary">Filter tasks</button><a href={careHref({ view: scope.view, week: scope.week })} className="button-secondary">Clear filters</a>
          </div>
        </form>
      </div>
      <dl className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">
        {(weekly ? [{ label: 'This week', value: weekItems.length, color: 'text-ink' }, { label: 'Unassigned', value: weekItems.filter(item => !item.assignedMemberId).length, color: 'text-gold' }, { label: weekItems.length ? `Busiest: ${weekday(busiest.date)}` : 'Busiest day', value: busiest.items.length, color: 'text-muted' }] : [{ label: 'Overdue', value: overdue.length, color: 'text-danger' }, { label: 'Today', value: today.length, color: 'text-gold' }, { label: 'Upcoming', value: upcoming.length, color: 'text-ink' }]).map(metric => (
          <div key={metric.label} className="premium-card min-w-0 rounded-2xl px-3 py-3.5 sm:px-5">
            <dt className="text-xs font-medium text-muted">{metric.label}</dt>
            <dd className={`mt-1.5 font-display text-2xl tabular-nums sm:text-3xl ${metric.color}`}>{metric.value}</dd>
          </div>
        ))}
      </dl>

      {selected && <div className="mb-6 flex items-center justify-between rounded-2xl border border-line bg-control px-5 py-3 text-sm text-gold"><span>Showing care for <strong>{selected.name}</strong></span><a href={careHref({ ...scope, horseId: undefined })} className="text-xs font-bold">Clear filter</a></div>}
      {weekly ? <section aria-label="Weekly care calendar" className="space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div><h2 className="font-display text-2xl">{displayDate(week.start)} – {displayDate(week.days[6])}</h2><p className="mt-1 text-xs text-muted">Monday–Sunday · due dates, not appointment times · UTC</p></div>
          <nav aria-label="Calendar week navigation" className="flex flex-wrap gap-2">
            {validCalendarDate(week.previous) && <a href={careHref({ ...scope, week: week.previous })} className="button-secondary">Previous week</a>}
            <a href={careHref({ ...scope, week: inputDate(now) })} className="button-secondary">This week</a>
            {validCalendarDate(week.next) && <a href={careHref({ ...scope, week: week.next })} className="button-secondary">Next week</a>}
          </nav>
        </header>
        {beforeWeek > 0 && <p className="rounded-xl border border-line bg-danger-soft p-4 text-sm text-danger">{beforeWeek} overdue {beforeWeek === 1 ? 'task needs' : 'tasks need'} attention before this week. <a href={careHref({ ...scope, view: undefined })} className="font-bold underline">Review overdue care</a></p>}
        <div className="grid gap-3 xl:grid-cols-7">
          {weekDays.map(day => {
            const today = inputDate(day.date) === inputDate(now);
            return <section key={inputDate(day.date)} aria-label={displayDate(day.date)} className={`min-w-0 rounded-2xl border p-3 ${today ? 'border-gold/60 bg-control' : 'border-line bg-paper'}`}>
              <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"><h3 className="text-sm font-semibold"><time dateTime={inputDate(day.date)} aria-current={today ? 'date' : undefined}>{weekday(day.date)} {day.date.getUTCDate()}</time>{today && <span className="ml-2 text-[10px] text-gold">Today</span>}</h3><span className="text-xs tabular-nums text-muted">{day.items.length} {day.items.length === 1 ? 'task' : 'tasks'}</span></header>
              <div className="space-y-3">{day.items.length ? day.items.map(item => <CareRow key={item.id} item={item} members={members} canAssign={canAssign} compact />) : <p className="py-4 text-xs text-muted">No care due.</p>}</div>
            </section>;
          })}
        </div>
        <section aria-label="Weekly workload" className="premium-card rounded-2xl p-5"><h3 className="text-sm font-bold">Workload this week</h3><p className="mt-1 text-xs text-muted">Scheduled care matching your current filters.</p>
          {workload.size ? <ul className="mt-4 flex flex-wrap gap-3">{Array.from(workload.entries()).sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label)).map(([key, entry]) => <li key={key} className="rounded-xl bg-control px-4 py-3 text-sm"><span className="font-semibold">{entry.label}</span><span className="ml-2 text-muted">{entry.count} {entry.count === 1 ? 'task' : 'tasks'}</span></li>)}</ul> : <p className="mt-4 text-sm text-muted">No care scheduled this week. Choose another week or adjust your filters.</p>}
        </section>
      </section> : <div className="space-y-6"><CareSection title="Overdue" note="Responsibilities that need attention now." items={overdue} members={members} canAssign={canAssign} /><CareSection title="Today" note="The stable’s priorities for today." items={today} members={members} canAssign={canAssign} /><CareSection title="Upcoming" note="Future care in chronological order." items={upcoming} members={members} canAssign={canAssign} /></div>}
      <div className="mt-8"><CareReminderPreference key={membership.id} leadDays={membership.careReminderLeadDays} hourUTC={membership.careReminderHourUTC} enabled={membership.careReminderEnabled} available={remindersAvailable()} manager={canAssign} farmName={membership.farm.name} /></div>
    </main></OptimisticTasksProvider>
  );
}
