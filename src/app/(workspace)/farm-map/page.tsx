import Link from 'next/link';
import { requireFarm } from '@/lib/farm-access';
import { getFarmMap } from '@/lib/farm-map-data';
import { canManageFarm } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
import { FarmMapEditor } from './FarmMapEditor';

export const dynamic = 'force-dynamic';

export default async function FarmMapPage() {
  const { farmId, membership } = await requireFarm();
  if (!canManageFarm(membership.role)) {
    return <main className="page-shell">
      <h1 className="font-display text-4xl">Farm map</h1>
      <p className="mt-3 text-muted">A farm manager can configure this map.</p>
      <Link href="/dashboard" className="button-secondary mt-5">Back to Overview</Link>
    </main>;
  }

  const [map, horses, tasks] = await Promise.all([
    getFarmMap(farmId),
    prisma.horse.findMany({
      where: { farmId, status: { not: 'RETIRED' } }, select: { id: true, name: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }],
    }),
    prisma.farmTask.findMany({
      where: { farmId, completedAt: null }, select: { id: true, title: true }, orderBy: [{ title: 'asc' }, { id: 'asc' }],
    }),
  ]);

  return <main className="page-shell">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><p className="eyebrow">{membership.farm.name}</p><h1 className="mt-2 font-display text-4xl">Farm map setup</h1></div>
      <Link href="/dashboard" className="button-secondary">Back to Overview</Link>
    </header>
    <FarmMapEditor key={farmId} farmId={farmId} map={map} horses={horses} tasks={tasks.map(({ id, title }) => ({ id, name: title }))} />
  </main>;
}
