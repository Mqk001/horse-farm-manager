import { HorseAvatar } from '@/components/HorseAvatar';
import { HorseSearchFilters } from '@/components/HorseSearchFilters';
import { InteriorHeader } from '@/components/InteriorHeader';
import { SearchHighlight } from '@/components/SearchHighlight';
import { horseSearchScore } from '@/lib/horse-search';
import { canManageFarm } from '@/lib/permissions';
import { singleParams } from '@/lib/input-validation';
import { requireFarm } from '@/lib/farm-access';
import { prisma } from '@/lib/prisma';
import { getDaysSince, activityOverdue } from '@/lib/care-dates';
import { WorkspaceLink as Link } from '@/components/WorkspaceLink';
import { ArrowUpRight, Clock3, Plus, ShieldCheck, Sparkles } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const statusLabels: Record<string, string> = { ACTIVE: 'Active', IN_TRAINING: 'In training', RESTING: 'Resting', MEDICAL_HOLD: 'Medical hold', RETIRED: 'Retired' };

function lastActivity(days: number | null) {
  if (days === null) return 'Not recorded';
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

export default async function HorsesPage(
  props: { searchParams: Promise<{ q?: string; status?: string; overdue?: string; sort?: string }> }
) {
  const searchParams = singleParams(await props.searchParams);
  const { membership } = await requireFarm();
  const now = new Date();
  const horses = await prisma.horse.findMany({
    where: { farmId: membership.farmId }, orderBy: { name: 'asc' },
    include: { rides: { orderBy: { dateTime: 'desc' }, take: 1, select: { dateTime: true } }, washes: { orderBy: { dateTime: 'desc' }, take: 1, select: { dateTime: true } } },
  });
  const attention = horses.filter((horse) => {
    const ride = horse.rides[0] ? getDaysSince(horse.rides[0].dateTime, now) : null;
    const groom = horse.washes[0] ? getDaysSince(horse.washes[0].dateTime, now) : null;
    return activityOverdue(ride, horse.rideIntervalDays) || activityOverdue(groom, horse.washIntervalDays);
  }).length;

  const query = (searchParams.q ?? '').trim().slice(0, 100);
  const scores = new Map(horses.map(horse => [horse.id, horseSearchScore(horse, query)]));
  const filtered = horses.filter(horse => {
    const ride = horse.rides[0] ? getDaysSince(horse.rides[0].dateTime, now) : null;
    const groom = horse.washes[0] ? getDaysSince(horse.washes[0].dateTime, now) : null;
    const overdue = activityOverdue(ride, horse.rideIntervalDays) || activityOverdue(groom, horse.washIntervalDays);
    return scores.get(horse.id) !== null
      && (!searchParams.status || horse.status === searchParams.status)
      && (searchParams.overdue !== 'yes' || overdue);
  });

  if (query && !searchParams.sort) filtered.sort((a, b) => (scores.get(a.id) ?? 0) - (scores.get(b.id) ?? 0) || a.name.localeCompare(b.name));
  if (searchParams.sort === 'name-desc') filtered.reverse();
  if (searchParams.sort === 'recent') filtered.sort((a, b) => (b.rides[0]?.dateTime.getTime() ?? 0) - (a.rides[0]?.dateTime.getTime() ?? 0));

  return (
    <main className="page-shell">
      <InteriorHeader
        title="Your horses"
        description="Horse profiles, ride and grooming records, and care schedules."
        icon={<Sparkles className="h-5 w-5" />}
        actions={<>
          <dl className="flex divide-x divide-line rounded-xl border border-line bg-paper">
            <div className="flex items-baseline gap-2 px-3 py-2.5"><dt className="order-2 text-xs text-muted">Total</dt><dd className="text-sm font-semibold tabular-nums">{horses.length}</dd></div>
            <div className="flex items-baseline gap-2 px-3 py-2.5"><dt className="order-2 text-xs text-muted">Need attention</dt><dd className={`text-sm font-semibold tabular-nums ${attention ? 'text-danger' : 'text-muted'}`}>{attention}</dd></div>
          </dl>
          {canManageFarm(membership.role) && <Link href="/horses/new" className="button-primary"><Plus aria-hidden="true" className="h-4 w-4" /> Add horse</Link>}
        </>}
      />

      <HorseSearchFilters query={query} status={searchParams.status ?? ''} overdue={searchParams.overdue ?? ''} sort={searchParams.sort ?? ''} scope={`${membership.userId}:${membership.farmId}`} />
      <p role="status" className="mb-5 text-sm text-muted">{filtered.length} of {horses.length} horses</p>
      <div id="horse-results">
      {horses.length > 0 && filtered.length === 0 && <div className="premium-card rounded-2xl p-10 text-center"><h2 className="font-display text-2xl">No matching horses</h2><p className="mt-2 text-sm">Try a shorter name, a breed, or clear the status and care filters.</p></div>}

      {horses.length === 0 ? (
        <div className="premium-card flex min-h-96 flex-col items-center justify-center rounded-3xl px-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success-soft text-gold"><Sparkles className="h-7 w-7" /></div>
          <h2 className="mt-6 font-display text-3xl">Begin your stable</h2><p className="mt-2 max-w-sm text-sm leading-6 text-muted">Create the first horse profile to start tracking activity and care.</p>
          {canManageFarm(membership.role) ? <Link href="/horses/new" className="button-primary mt-6">Add your first horse</Link> : <p className="mt-6 text-sm text-muted">Your manager can add the first horse.</p>}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(horse => {
            const rideDays = horse.rides[0] ? getDaysSince(horse.rides[0].dateTime, now) : null;
            const groomDays = horse.washes[0] ? getDaysSince(horse.washes[0].dateTime, now) : null;
            const rideOverdue = activityOverdue(rideDays, horse.rideIntervalDays);
            const groomOverdue = activityOverdue(groomDays, horse.washIntervalDays);
            const needsAttention = rideOverdue || groomOverdue;
            return (
              <Link key={horse.id} href={`/horses/${horse.id}`} data-horse-result className="premium-card group grid gap-4 rounded-2xl p-4 transition-colors hover:border-gold/70 sm:p-5">
                <div className="flex min-w-0 items-center gap-3.5">
                  <HorseAvatar id={horse.id} name={horse.name} photo={horse.photo} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-line bg-control font-display text-2xl text-gold" />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-2xl"><SearchHighlight text={horse.name} query={query} /></h2>
                    <p className="mt-1 truncate text-xs text-muted"><SearchHighlight text={[horse.breed, horse.age !== null ? `${horse.age} years` : null].filter(Boolean).join(' · ') || 'Profile details pending'} query={query} /></p>
                  </div>
                  <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-faint transition-colors group-hover:text-gold" />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${needsAttention ? 'bg-danger-soft text-danger' : 'bg-control text-muted'}`}>{needsAttention ? 'Attention' : statusLabels[horse.status] ?? horse.status}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className={`rounded-xl p-3 ${rideOverdue ? 'bg-danger-soft' : 'bg-control/65'}`}><div className="flex items-center gap-1.5 text-[11px] font-medium text-faint"><Clock3 aria-hidden="true" className="h-3 w-3 shrink-0" /> Last ride</div><p className={`mt-1 text-xs font-semibold ${rideOverdue ? 'text-danger' : 'text-ink'}`}>{lastActivity(rideDays)}</p></div>
                  <div className={`rounded-xl p-3 ${groomOverdue ? 'bg-danger-soft' : 'bg-control/65'}`}><div className="flex items-center gap-1.5 text-[11px] font-medium text-faint"><ShieldCheck aria-hidden="true" className="h-3 w-3 shrink-0" /> Grooming</div><p className={`mt-1 text-xs font-semibold ${groomOverdue ? 'text-danger' : 'text-ink'}`}>{lastActivity(groomDays)}</p></div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
      </div>
    </main>
  );
}
