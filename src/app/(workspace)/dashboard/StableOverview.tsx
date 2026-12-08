import { WorkspaceStable, type OverviewHorse, type OverviewWork } from '@/components/WorkspaceStable';
import type { SummaryActivity } from '@/components/StableSummary';
import { CARE_FORECAST_DAYS } from '@/lib/care-dates';
import { getFarmMap } from '@/lib/farm-map-data';
import { prisma } from '@/lib/prisma';

export async function StableOverview({ farmId, staffMemberId, horses, careWork, recent, now, manager, farmName }: {
  farmId: string;
  staffMemberId?: string;
  horses: OverviewHorse[];
  careWork: OverviewWork[];
  recent: SummaryActivity[];
  now: Date;
  manager: boolean;
  farmName: string;
}) {
  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart.getTime() + 86400000);
  const [map, tasks, completedCare] = await Promise.all([
    getFarmMap(farmId, staffMemberId),
    prisma.farmTask.findMany({
      where: {
        farmId,
        ...(staffMemberId ? { assignedMemberId: staffMemberId } : {}),
        OR: [{ completedAt: null }, { completedAt: { gte: dayStart, lt: dayEnd } }],
      },
      select: { id: true, title: true, zoneId: true, dueDate: true, completedAt: true },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
    }),
    prisma.careCompletion.findMany({
      where: {
        horse: { farmId }, completedAt: { gte: dayStart, lt: dayEnd }, legacy: false,
        ...(staffMemberId ? { careItem: { assignedMemberId: staffMemberId } } : {}),
      },
      select: { id: true, itemName: true, horse: { select: { name: true, zoneId: true } } },
      orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
    }),
  ]);
  const weekLabels = ['Today', ...Array.from({ length: CARE_FORECAST_DAYS - 1 }, (_, index) =>
    new Date(dayStart.getTime() + (index + 1) * 86400000).toLocaleDateString('en-US', { day: 'numeric', timeZone: 'UTC' }))];
  return <WorkspaceStable map={map} farmName={farmName} manager={manager} horses={horses} weekLabels={weekLabels} recent={recent}
    todayLabel={manager ? 'Farm overview' : 'My work overview'}
    work={[
      ...tasks.map(task => ({
        id: task.id, key: `farm:${task.id}`, zoneId: task.zoneId, title: task.title, done: Boolean(task.completedAt),
        day: task.dueDate ? Math.floor((task.dueDate.getTime() - dayStart.getTime()) / 86400000) : undefined,
      })),
      ...completedCare.map(item => ({
        id: item.id, key: `history:${item.id}`, zoneId: item.horse.zoneId,
        title: `${item.itemName} for ${item.horse.name}`, done: true,
      })),
      ...careWork,
    ]} />;
}
