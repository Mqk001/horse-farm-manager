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
import { getDaysSince, activityOverdue, CARE_FORECAST_DAYS, careStatus } from '@/lib/care-dates';
import { AlertCircle, ArrowUpRight, CalendarDays, CheckCircle2, ShieldCheck } from 'lucide-react';

export const dynamic = 'force-dynamic';

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function formatDate(date: Date) {
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

function timeAgo(date: Date) {
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`;
  return `${Math.floor(seconds / 86400)} days ago`;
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
      select: { id: true, name: true, rideIntervalDays: true, washIntervalDays: true, rides: { orderBy: { dateTime: 'desc' }, take: 1, select: { dateTime: true } }, washes: { orderBy: { dateTime: 'desc' }, take: 1, select: { dateTime: true } } },
    }),
    prisma.rideLog.findMany({ where: { horse: { farmId: membership.farmId } }, orderBy: { dateTime: 'desc' }, take: 5, select: { id: true, horseId: true, riderName: true, dateTime: true, horse: { select: { name: true } } } }),
    prisma.washLog.findMany({ where: { horse: { farmId: membership.farmId } }, orderBy: { dateTime: 'desc' }, take: 5, select: { id: true, horseId: true, type: true, dateTime: true, horse: { select: { name: true } } } }),
    prisma.vetItem.findMany({ where: { nextDueDate: { not: null, lt: forecastEnd }, horse: { farmId: membership.farmId } }, select: { id: true, horseId: true, itemName: true, itemType: true, assignedMemberId: true, nextDueDate: true, horse: { select: { name: true, zoneId: true } } }, orderBy: { nextDueDate: 'asc' } }),
    prisma.farmTask.findMany({ where: { farmId: membership.farmId, assignedMemberId: membership.id, completedAt: null }, select: { id: true, title: true, dueDate: true }, orderBy: { createdAt: 'asc' } }),
  ]);

  const careItems = forecastCare.filter(item => item.nextDueDate! <= nextWeek);
  const myTasks = careItems.filter(item => item.assignedMemberId === membership.id);
  const overdueHorses = horses.filter((horse) => {
    const rideDays = horse.rides[0] ? getDaysSince(horse.rides[0].dateTime, now) : null;
    const washDays = horse.washes[0] ? getDaysSince(horse.washes[0].dateTime, now) : null;
    return activityOverdue(rideDays, horse.rideIntervalDays) || activityOverdue(washDays, horse.washIntervalDays);
  });
  const overdueCare = careItems.filter((item) => careStatus(item.nextDueDate!, now) === 'overdue');
  const upcomingCare = careItems.filter((item) => careStatus(item.nextDueDate!, now) !== 'overdue');
  const dueToday = upcomingCare.filter(item => careStatus(item.nextDueDate!, now) === 'today');
  const attentionCount = overdueHorses.length + overdueCare.length;
  const activities = [
    ...recentRides.map((item) => ({ id: item.id, kind: 'Ride', horse: item.horse.name, horseId: item.horseId, detail: item.riderName, date: item.dateTime })),
    ...recentWashes.map((item) => ({ id: item.id, kind: 'Grooming', horse: item.horse.name, horseId: item.horseId, detail: item.type.replaceAll('_', ' '), date: item.dateTime })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 6);

  return (
    <OptimisticTasksProvider key={membership.farmId} farmId={membership.farmId}><main className="page-shell stable-dashboard">
      <header className="stable-dashboard-header">
        <div>
          <p className="eyebrow">{formatDate(now)}</p>
          <h1 className="font-display text-ink">{greeting()}.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted">{isStaff ? 'Your assigned care and quick activity logging for the day ahead.' : 'Overdue care, upcoming tasks, and recent rides and grooming.'}</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-line bg-control/60 px-4 py-2 text-xs font-semibold text-muted">
          <span className="h-2 w-2 rounded-full bg-success" /> {isStaff ? 'My work' : 'Farm overview'}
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
          <div><h2 className="font-display text-2xl">My tasks</h2><p className="mt-1 text-xs text-muted">Your farm tasks and care due in the next 7 days. Dates use UTC.</p></div>
          <Link href="/care?assigned=mine" className="shrink-0 text-xs font-bold text-gold">View all assigned</Link>
        </div>
        {farmTasks.map(task => <OptimisticTaskRow taskKey={`farm:${task.id}`} key={task.id} label={task.title} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-7"><div><p className="text-sm font-bold">{task.title}</p><p className="mt-1 text-xs text-muted">Farm task · {task.dueDate ? `Due ${displayDate(task.dueDate)}` : 'No due date'}</p></div><CareTaskForm action={completeFarmTask} optimistic="complete"><input type="hidden" name="id" value={task.id} /><button className="button-primary" aria-label={`Complete ${task.title}`}>Complete</button></CareTaskForm></OptimisticTaskRow>)}
        {myTasks.length ? myTasks.map(item => <OptimisticTaskRow taskKey={`care:${item.id}:${item.nextDueDate!.toISOString()}`} key={item.id} label={`${item.horse.name} · ${item.itemName}`} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 last:border-0 sm:px-7">
          <div><Link href={`/horses/${item.horseId}`} className="text-sm font-bold">{item.horse.name} · {item.itemName}</Link><p className={`mt-1 text-xs ${careStatus(item.nextDueDate!, now) === 'overdue' ? 'text-danger' : 'text-muted'}`}>{careStatus(item.nextDueDate!, now) === 'overdue' ? 'Overdue · ' : careStatus(item.nextDueDate!, now) === 'today' ? 'Due today · ' : 'Due '}{displayDate(item.nextDueDate!)}</p></div>
          <CareTaskForm action={completeCareItem} optimistic="complete" completionDetails><input type="hidden" name="id" value={item.id} /><input type="hidden" name="expectedDueDate" value={item.nextDueDate!.toISOString()} /><button className="button-primary" aria-label={`Complete ${item.itemName} for ${item.horse.name}`}>Complete</button></CareTaskForm>
        </OptimisticTaskRow>) : !farmTasks.length ? <p className="px-5 py-8 text-sm text-muted">No care assigned to you is due in the next 7 days. <Link href="/care?assigned=mine" className="font-semibold text-gold">View all assigned care</Link></p> : null}
      </section>

      </div>

      {canManageFarm(membership.role) && <Suspense fallback={<section aria-label="Loading manager overview" aria-busy="true" className="mb-8"><h2 className="font-display text-3xl">Today’s priorities</h2><div aria-hidden="true" className="mt-4 grid gap-4 xl:grid-cols-3">{[0, 1, 2].map(index => <div key={index} className="premium-card h-64 rounded-2xl motion-safe:animate-pulse" />)}</div></section>}><ManagerDailyOverview farmId={membership.farmId} userId={membership.userId} /></Suspense>}
      <DashboardActivity horses={horses.map(({ id, name }) => ({ id, name }))} />

      <section aria-label="Care summary" className="premium-card mb-6 flex flex-wrap items-center gap-5 rounded-2xl p-5 text-sm">
        <Link href="/care" className="font-semibold text-danger">{overdueCare.length} overdue care tasks</Link>
        <Link href="/care" className="font-semibold text-gold">{dueToday.length} care tasks due today</Link>
        <Link href="/horses?overdue=yes" className="font-semibold text-gold">{overdueHorses.length} horses overdue for activity</Link>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.45fr_.85fr]">
        <section className="premium-card overflow-hidden rounded-3xl">
          <div className="flex items-center justify-between border-b border-line px-5 py-5 sm:px-7">
            <div><p className="eyebrow">Priority</p><h2 className="mt-1 font-display text-2xl">Needs attention</h2></div>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${attentionCount ? 'bg-danger-soft text-danger' : 'bg-success-soft text-gold'}`}>{attentionCount ? `${attentionCount} open` : 'All clear'}</span>
          </div>
          {attentionCount === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-gold"><ShieldCheck className="h-6 w-6" /></div>
              <h3 className="mt-5 font-display text-2xl">Everything is on schedule</h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted">No overdue activity or care is waiting for your attention today.</p>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {overdueCare.slice(0, 4).map((item) => (
                <OptimisticTaskRow taskKey={`care:${item.id}:${item.nextDueDate!.toISOString()}`} label={`${item.horse.name} · ${item.itemName}`} key={item.id} className="group flex flex-wrap items-center gap-4 px-5 py-4 transition hover:bg-control sm:px-7">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger"><CalendarDays className="h-[18px] w-[18px]" /></div>
                  <div className="min-w-0 flex-1"><Link href={`/care?horseId=${item.horseId}`} className="text-sm font-bold text-ink">{item.itemName}</Link><p className="mt-1 text-xs text-muted">{item.horse.name} · overdue care</p></div>
                  <CareTaskForm action={completeCareItem} optimistic="complete" completionDetails><input type="hidden" name="id" value={item.id} /><input type="hidden" name="expectedDueDate" value={item.nextDueDate!.toISOString()} /><button className="button-primary" aria-label={`Complete ${item.itemName} for ${item.horse.name}`}>Complete</button></CareTaskForm>
                </OptimisticTaskRow>
              ))}
              {overdueHorses.slice(0, Math.max(0, 5 - Math.min(4, overdueCare.length))).map((horse) => (
                <Link key={horse.id} href={`/horses/${horse.id}`} className="group flex items-center gap-4 px-5 py-4 transition hover:bg-control sm:px-7">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-soft font-display text-lg text-gold">{horse.name.charAt(0)}</div>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-ink">{horse.name}</p><p className="mt-1 text-xs text-muted">Ride or grooming schedule needs review</p></div>
                  <ArrowUpRight className="h-4 w-4 text-faint transition group-hover:text-ink" />
                </Link>
              ))}
              <Link href="/care" className="block px-7 py-4 text-xs font-bold text-gold">View full care schedule →</Link>
            </div>
          )}
        </section>

        <section className="premium-card overflow-hidden rounded-3xl">
          <div className="flex items-center justify-between border-b border-line px-5 py-5 sm:px-6">
            <div><p className="eyebrow">Coming up</p><h2 className="mt-1 font-display text-2xl">Care schedule</h2></div>
            <Link href="/care" className="text-xs font-bold text-gold hover:text-ink">View all</Link>
          </div>
          <div className="p-3">
            {upcomingCare.length === 0 ? <p className="px-3 py-12 text-center text-sm text-muted">No care due in the next 7 days.</p> : upcomingCare.slice(0, 5).map((item) => (
              <OptimisticTaskRow taskKey={`care:${item.id}:${item.nextDueDate!.toISOString()}`} label={`${item.horse.name} · ${item.itemName}`} key={item.id} className="flex flex-wrap items-center gap-4 rounded-2xl px-3 py-3 hover:bg-control">
                <div className="w-11 shrink-0 text-center"><p className="text-[10px] font-bold uppercase tracking-wider text-gold">{item.nextDueDate!.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</p><p className="font-display text-2xl leading-none">{item.nextDueDate!.getUTCDate()}</p></div>
                <div className="h-8 w-px bg-line" />
                <div className="min-w-0 flex-1"><Link href={`/care?horseId=${item.horseId}`} className="text-sm font-bold">{item.itemName}</Link><p className="mt-1 text-xs text-muted">{item.horse.name} · {item.itemType.replaceAll('_', ' ')}</p></div>
                <CareTaskForm action={completeCareItem} optimistic="complete" completionDetails><input type="hidden" name="id" value={item.id} /><input type="hidden" name="expectedDueDate" value={item.nextDueDate!.toISOString()} /><button className="button-primary" aria-label={`Complete ${item.itemName} for ${item.horse.name}`}>Complete</button></CareTaskForm>
              </OptimisticTaskRow>
            ))}
          </div>
        </section>
      </div>

      <section className="premium-card mt-6 overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-5 sm:px-7"><div><p className="eyebrow">Stable log</p><h2 className="mt-1 font-display text-2xl">Recent activity</h2></div><CheckCircle2 className="h-5 w-5 text-faint" /></div>
        {activities.length === 0 ? <p className="px-7 py-12 text-center text-sm text-muted">Activity will appear here as your team records it.</p> : (
          <div className="grid divide-y divide-line md:grid-cols-2 md:divide-x md:divide-y-0">
            {activities.map((activity) => (
              <Link href={`/horses/${activity.horseId}`} key={`${activity.kind}-${activity.id}`} className="flex items-center gap-4 px-5 py-4 sm:px-7">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-control font-display text-lg text-gold">{activity.horse.charAt(0)}</div>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{activity.horse} <span className="font-normal text-muted">· {activity.kind}</span></p><p className="mt-1 truncate text-xs text-faint">{activity.detail}</p></div>
                <span className="whitespace-nowrap text-[11px] text-faint">{timeAgo(activity.date)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main></OptimisticTasksProvider>
  );
}
