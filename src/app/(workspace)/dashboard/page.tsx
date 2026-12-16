import { OptimisticTaskRow, OptimisticTasksProvider } from '@/components/OptimisticTaskRow';
import { Suspense } from 'react';
import { StableOverview } from './StableOverview';
import { ManagerDailyOverview } from '@/components/ManagerDailyOverview';
import { canManageFarm } from '@/lib/permissions';
import { completeFarmTask } from '@/app/(workspace)/team/actions';
import { DashboardActivity } from '@/components/DashboardActivity';
import { CareTaskForm } from '@/components/CareTaskForm';
import { completeCareItem } from '@/app/(workspace)/care/actions';
import { displayDate } from '@/lib/care-dates';
import { requireFarm } from '@/lib/farm-access';
import { WorkspaceLink as Link } from '@/components/WorkspaceLink';
import { prisma } from '@/lib/prisma';
import { CARE_FORECAST_DAYS, careStatus } from '@/lib/care-dates';

export const dynamic = 'force-dynamic';

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function formatDate(date: Date) {
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}


export default async function Dashboard() {
  const { membership } = await requireFarm();
  const isStaff = membership.role === 'STAFF';
  const now = new Date();
  const nextWeek = new Date(now); nextWeek.setUTCDate(now.getUTCDate() + 7);


  const dayStart = new Date(now); dayStart.setUTCHours(0, 0, 0, 0);
  const forecastEnd = new Date(dayStart.getTime() + CARE_FORECAST_DAYS * 86400000);
  const [horses, recentRides, recentWashes, forecastCare, farmTasks] = await Promise.all([
    prisma.horse.findMany({
      where: { farmId: membership.farmId, status: { not: 'RETIRED' } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.rideLog.findMany({ where: { horse: { farmId: membership.farmId } }, orderBy: { dateTime: 'desc' }, take: 5, select: { id: true, horseId: true, riderName: true, dateTime: true, horse: { select: { name: true } } } }),
    prisma.washLog.findMany({ where: { horse: { farmId: membership.farmId } }, orderBy: { dateTime: 'desc' }, take: 5, select: { id: true, horseId: true, type: true, dateTime: true, horse: { select: { name: true } } } }),
    prisma.vetItem.findMany({ where: { nextDueDate: { not: null, lt: forecastEnd }, horse: { farmId: membership.farmId } }, select: { id: true, horseId: true, itemName: true, itemType: true, assignedMemberId: true, nextDueDate: true, horse: { select: { name: true, zoneId: true } } }, orderBy: { nextDueDate: 'asc' } }),
    prisma.farmTask.findMany({ where: { farmId: membership.farmId, assignedMemberId: membership.id, completedAt: null }, select: { id: true, title: true, dueDate: true }, orderBy: { createdAt: 'asc' } }),
  ]);

  const careItems = forecastCare.filter(item => item.nextDueDate! <= nextWeek);
  const myTasks = careItems.filter(item => item.assignedMemberId === membership.id);
  const activities = [
    ...recentRides.map((item) => ({ id: item.id, kind: 'Ride', horse: item.horse.name, horseId: item.horseId, detail: item.riderName, date: item.dateTime })),
    ...recentWashes.map((item) => ({ id: item.id, kind: 'Grooming', horse: item.horse.name, horseId: item.horseId, detail: item.type.replaceAll('_', ' ').toLowerCase().replace(/^./, char => char.toUpperCase()), date: item.dateTime })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 6);

  return (
    <OptimisticTasksProvider key={membership.farmId} farmId={membership.farmId}><main className="page-shell stable-dashboard">
      <header className="stable-dashboard-header">
        <div>
          <p className="eyebrow">{formatDate(now)}</p>
          <h1 className="font-display text-ink">{greeting()}.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted">{isStaff ? 'Your tasks for the week and quick ride and grooming logs.' : 'Your tasks, the farm map, and recent rides and grooming.'}</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-line bg-control/60 px-4 py-2 text-xs font-semibold text-muted">
          <span className="h-2 w-2 rounded-full bg-success" /> {membership.farm.name}
        </div>
      </header>

      <div className="stable-dashboard-order">
        <Suspense fallback={<div className="stable-map-unconfigured" aria-busy="true" aria-label="Loading farm map" />}>
          <StableOverview farmId={membership.farmId} farmName={membership.farm.name} staffMemberId={isStaff ? membership.id : undefined}
            manager={canManageFarm(membership.role)} now={now} horses={horses.map(({ id, name }) => ({ id, name }))}
            recent={activities.map(item => ({ id: `${item.kind}-${item.id}`, title: item.horse, detail: `${item.kind} · ${item.detail}` }))}
            careWork={(isStaff ? forecastCare.filter(item => item.assignedMemberId === membership.id) : forecastCare).map(item => ({
              id: item.id, title: `${item.itemName} for ${item.horse.name}`, zoneId: item.horse.zoneId,
              key: `care:${item.id}:${item.nextDueDate!.toISOString()}`, expectedDue: item.nextDueDate!.toISOString(),
              day: Math.floor((item.nextDueDate!.getTime() - dayStart.getTime()) / 86400000),
            }))}
          />
        </Suspense>
      <section className="premium-card stable-today overflow-hidden rounded-2xl" aria-label="My tasks">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-5 sm:px-7">
          <div><h2 className="font-display text-2xl">Your tasks</h2><p className="mt-1 text-xs text-muted">Due in the next 7 days.</p></div>
          <Link href="/care?assigned=mine" className="shrink-0 text-xs font-bold text-gold">See all →</Link>
        </div>
        {farmTasks.map(task => <OptimisticTaskRow taskKey={`farm:${task.id}`} key={task.id} label={task.title} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-7"><div><p className="text-sm font-bold">{task.title}</p><p className="mt-1 text-xs text-muted">Farm task · {task.dueDate ? `Due ${displayDate(task.dueDate)}` : 'No due date'}</p></div><CareTaskForm action={completeFarmTask} optimistic="complete"><input type="hidden" name="id" value={task.id} /><button className="button-primary" aria-label={`Complete ${task.title}`}>Mark done</button></CareTaskForm></OptimisticTaskRow>)}
        {myTasks.length ? myTasks.map(item => <OptimisticTaskRow taskKey={`care:${item.id}:${item.nextDueDate!.toISOString()}`} key={item.id} label={`${item.horse.name} · ${item.itemName}`} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 last:border-0 sm:px-7">
          <div><Link href={`/horses/${item.horseId}`} className="text-sm font-bold">{item.horse.name} · {item.itemName}</Link><p className={`mt-1 text-xs ${careStatus(item.nextDueDate!, now) === 'overdue' ? 'text-danger' : 'text-muted'}`}>{careStatus(item.nextDueDate!, now) === 'overdue' ? 'Overdue · ' : careStatus(item.nextDueDate!, now) === 'today' ? 'Due today · ' : 'Due '}{displayDate(item.nextDueDate!)}</p></div>
          <CareTaskForm action={completeCareItem} optimistic="complete" completionDetails><input type="hidden" name="id" value={item.id} /><input type="hidden" name="expectedDueDate" value={item.nextDueDate!.toISOString()} /><button className="button-primary" aria-label={`Complete ${item.itemName} for ${item.horse.name}`}>Mark done</button></CareTaskForm>
        </OptimisticTaskRow>) : !farmTasks.length ? <p className="px-5 py-8 text-sm text-muted">Nothing due for you in the next 7 days. <Link href="/care?assigned=mine" className="font-semibold text-gold">See all</Link></p> : null}
      </section>

      </div>

      {canManageFarm(membership.role) && <Suspense fallback={<section aria-label="Loading manager overview" aria-busy="true" className="mb-8"><h2 className="font-display text-3xl">Needs attention</h2><div aria-hidden="true" className="mt-4 grid gap-4 xl:grid-cols-3">{[0, 1, 2].map(index => <div key={index} className="premium-card h-64 rounded-2xl motion-safe:animate-pulse" />)}</div></section>}><ManagerDailyOverview farmId={membership.farmId} userId={membership.userId} /></Suspense>}
      <DashboardActivity horses={horses.map(({ id, name }) => ({ id, name }))} />

    </main></OptimisticTasksProvider>
  );
}
