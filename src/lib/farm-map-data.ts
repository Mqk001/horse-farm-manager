import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { canManageFarm } from './permissions';
import { prisma } from './prisma';
import { FARM_MAP_ZONE_LIMIT, FARM_ZONE_KINDS, FARM_ZONE_STATUSES, type FarmMap, type FarmMapZone } from './farm-map-types';

const recordId = z.string().min(1).max(100);
const zoneInput = z.object({
  id: recordId,
  name: z.string().trim().min(1).max(80),
  kind: z.enum(FARM_ZONE_KINDS),
  x: z.number().min(0).max(97),
  y: z.number().min(0).max(97),
  width: z.number().min(3).max(100),
  height: z.number().min(3).max(100),
  capacity: z.number().int().min(0).max(1000).nullable(),
  status: z.enum(FARM_ZONE_STATUSES),
  notes: z.string().trim().max(500).nullable(),
  horseIds: z.array(recordId).max(100),
  taskIds: z.array(recordId).max(100),
}).strict().refine(zone => zone.x + zone.width <= 100 && zone.y + zone.height <= 100, {
  message: 'Every zone must fit inside the map.',
});

export const farmMapInput = z.object({
  farmId: recordId,
  expectedVersion: z.number().int().min(0),
  zones: z.array(zoneInput).max(FARM_MAP_ZONE_LIMIT),
}).strict();

export type FarmMapInput = z.infer<typeof farmMapInput>;

export class FarmMapError extends Error {
  constructor(message: string, readonly status = 409) { super(message); }
}

export function farmMapImageUrl(farmId: string, version: string) {
  return '/api/farm-map/image?' + new URLSearchParams({ farmId, v: version }).toString();
}

export async function getFarmMap(farmId: string, staffMemberId?: string): Promise<FarmMap | null> {
  const map = await prisma.farmLayout.findUnique({
    where: { farmId },
    select: {
      version: true,
      updatedAt: true,
      image: { select: { version: true } },
      zones: {
        where: { archivedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true, name: true, kind: true, x: true, y: true, width: true, height: true, capacity: true, status: true, notes: true,
          horses: { where: { status: { not: 'RETIRED' } }, select: { id: true } },
          tasks: { where: { completedAt: null, ...(staffMemberId ? { assignedMemberId: staffMemberId } : {}) }, select: { id: true } },
        },
      },
    },
  });
  if (!map) return null;
  return {
    version: map.version,
    updatedAt: map.updatedAt.toISOString(),
    imageUrl: map.image ? farmMapImageUrl(farmId, map.image.version) : null,
    zones: map.zones.map(({ horses, tasks, ...zone }) => ({
      ...zone, horseIds: horses.map(horse => horse.id), taskIds: tasks.map(task => task.id),
    })),
  };
}

export async function lockFarmMap(tx: Prisma.TransactionClient, farmId: string, memberId: string, expectedVersion: number) {
  await tx.farm.update({ where: { id: farmId }, data: { updatedAt: new Date() } });
  const actor = await tx.farmMember.findFirst({ where: { id: memberId, farmId }, select: { role: true, status: true } });
  if (actor?.status !== 'ACTIVE' || !canManageFarm(actor.role)) throw new FarmMapError('Only active farm managers can edit the map.', 403);
  const layout = await tx.farmLayout.findUnique({ where: { farmId }, select: { version: true } });
  if ((layout?.version ?? 0) !== expectedVersion) throw new FarmMapError('The published farm map changed. Reload it before publishing again.');
}

function zoneAssignments(zones: FarmMapZone[], key: 'horseIds' | 'taskIds') {
  const assigned = new Map<string, string>();
  for (const zone of zones) {
    for (const id of zone[key]) {
      if (assigned.has(id)) throw new FarmMapError('A horse or task cannot be assigned to more than one zone.', 400);
      assigned.set(id, zone.id);
    }
  }
  return assigned;
}

function assignmentChanges(rows: { id: string; zoneId: string | null }[], desired: Map<string, string>) {
  const known = new Set(rows.map(row => row.id));
  if ([...desired.keys()].some(id => !known.has(id))) throw new FarmMapError('A horse or open task was changed or is unavailable. Reload the published map and try again.');
  const changes = new Map<string | null, string[]>();
  for (const row of rows) {
    const zoneId = desired.get(row.id) ?? null;
    if (zoneId === row.zoneId) continue;
    const ids = changes.get(zoneId) ?? [];
    ids.push(row.id);
    changes.set(zoneId, ids);
  }
  return changes;
}

export async function publishFarmMap({ farmId, expectedVersion, zones }: FarmMapInput, memberId: string) {
  const ids = zones.map(zone => zone.id);
  if (new Set(ids).size !== ids.length) throw new FarmMapError('Each zone must have a unique identifier.', 400);
  const horseAssignments = zoneAssignments(zones, 'horseIds');
  const taskAssignments = zoneAssignments(zones, 'taskIds');
  return prisma.$transaction(async tx => {
    await lockFarmMap(tx, farmId, memberId, expectedVersion);
    const [savedZones, horses, tasks] = await Promise.all([
      tx.farmZone.findMany({ where: { farmId, OR: [{ archivedAt: null }, { id: { in: ids } }] } }),
      tx.horse.findMany({
        where: { farmId, status: { not: 'RETIRED' }, OR: [{ zoneId: { not: null } }, { id: { in: [...horseAssignments.keys()] } }] },
        select: { id: true, zoneId: true },
      }),
      tx.farmTask.findMany({
        where: { farmId, completedAt: null, OR: [{ zoneId: { not: null } }, { id: { in: [...taskAssignments.keys()] } }] },
        select: { id: true, zoneId: true },
      }),
    ]);
    const horseChanges = assignmentChanges(horses, horseAssignments);
    const taskChanges = assignmentChanges(tasks, taskAssignments);
    const savedById = new Map(savedZones.map(zone => [zone.id, zone]));
    const layout = await tx.farmLayout.upsert({
      where: { farmId },
      create: { farmId },
      update: { version: { increment: 1 } },
      select: { version: true },
    });
    const archivedIds = savedZones.filter(zone => !zone.archivedAt && !ids.includes(zone.id)).map(zone => zone.id);
    if (archivedIds.length) await tx.farmZone.updateMany({ where: { farmId, id: { in: archivedIds } }, data: { archivedAt: new Date() } });
    for (const [sortOrder, zone] of zones.entries()) {
      const { id, name, kind, x, y, width, height, capacity, status, notes } = zone;
      const data = { name, kind, x, y, width, height, capacity, status, notes: notes || null, sortOrder, archivedAt: null };
      const old = savedById.get(id);
      if (!old) await tx.farmZone.create({ data: { id, farmId, ...data } });
      else if (Object.entries(data).some(([key, value]) => old[key as keyof typeof data] !== value)) {
        await tx.farmZone.update({ where: { farmId_id: { farmId, id } }, data });
      }
    }
    for (const [zoneId, ids] of horseChanges) {
      const result = await tx.horse.updateMany({ where: { farmId, id: { in: ids }, status: { not: 'RETIRED' } }, data: { zoneId } });
      if (result.count !== ids.length) throw new FarmMapError('A horse changed while the map was being published.');
    }
    for (const [zoneId, ids] of taskChanges) {
      const result = await tx.farmTask.updateMany({ where: { farmId, id: { in: ids }, completedAt: null }, data: { zoneId } });
      if (result.count !== ids.length) throw new FarmMapError('A task changed while the map was being published.');
    }
    return layout;
  });
}
