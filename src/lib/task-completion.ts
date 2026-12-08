import { createHash } from 'node:crypto';
import { z } from 'zod';
import { prisma } from './prisma';
import { canManageFarm } from './permissions';
import { completionDetails } from './completion-details';
import { validateFormData } from './request-limits';

type Actor = { farmId: string; user: { id: string; name: string | null; email: string } };
type CompletionViewer = Actor & { membership: { id: string; role: string } };
export const completionTaskId = z.string().min(1).max(100);
export const completionDueDate = z.string().datetime();
export class TaskCompletionError extends Error {
  constructor(message: string, readonly status = 409) { super(message); }
}

function farmTaskScope(id: string, farmId: string, member: { id: string; role: string }) {
  return { id, farmId, ...(!canManageFarm(member.role) ? { assignedMemberId: member.id } : {}) };
}

function careReceiptScope(actor: Actor, id: string, expectedDue: string, requestId: string) {
  // Bind the idempotency key to the specific farm, actor, task and occurrence.
  const completionRequestId = createHash('sha256').update(JSON.stringify([actor.farmId, actor.user.id, id, expectedDue, requestId])).digest('hex');
  return { completionRequestId, careItemId: id, horse: { farmId: actor.farmId } };
}

export async function verifyFarmCompletion(id: string, actor: CompletionViewer) {
  const task = await prisma.farmTask.findFirst({
    where: farmTaskScope(id, actor.farmId, actor.membership),
    select: { completedAt: true },
  });
  if (!task) throw new TaskCompletionError('This task is no longer assigned to you or is unavailable.', 404);
  return task.completedAt ? 'completed' : 'retryable';
}

export async function verifyCareCompletion(id: string, expectedDue: string, requestId: string, actor: Actor) {
  const scope = careReceiptScope(actor, id, expectedDue, requestId);
  const receipt = await prisma.careCompletion.findFirst({
    where: scope,
    select: { id: true },
  });
  if (receipt) return 'completed';
  const item = await prisma.vetItem.findFirst({
    where: { id, horse: { farmId: actor.farmId } },
    select: { nextDueDate: true },
  });
  if (item?.nextDueDate?.toISOString() === expectedDue) return 'retryable';
  // A write may have committed between the receipt and task reads.
  if (await prisma.careCompletion.findFirst({ where: scope, select: { id: true } })) return 'completed';
  if (!item) throw new TaskCompletionError('Care task unavailable.', 404);
  throw new TaskCompletionError('This occurrence changed. Refresh to see the current schedule.');
}

export async function recordFarmCompletion(data: FormData, { farmId, user }: Actor) {
  validateFormData(data);
  const id = completionTaskId.parse(data.get('id'));
  await prisma.$transaction(async tx => {
    await tx.farm.update({ where: { id: farmId }, data: { updatedAt: new Date() } });
    const actor = await tx.farmMember.findUnique({ where: { farmId_userId: { farmId, userId: user.id } } });
    if (actor?.status !== 'ACTIVE') throw new TaskCompletionError('Active membership required.', 403);
    const task = await tx.farmTask.findFirst({ where: farmTaskScope(id, farmId, actor) });
    if (!task) throw new TaskCompletionError('This task is no longer assigned to you or is unavailable.', 404);
    // A retry after a lost response must not overwrite the original completion.
    if (task.completedAt) return;
    await tx.farmTask.update({ where: { id }, data: { completedAt: new Date(), completedByName: user.name || user.email } });
  });
}

export async function recordCareCompletion(data: FormData, access: Actor, requestId?: string) {
  const { farmId, user } = access;
  validateFormData(data);
  let details: ReturnType<typeof completionDetails>;
  try { details = completionDetails(data); }
  catch { throw new TaskCompletionError('Check the completion notes, product, and cost.', 400); }
  const id = completionTaskId.parse(data.get('id'));
  const expectedDue = completionDueDate.parse(data.get('expectedDueDate'));
  const receiptScope = requestId ? careReceiptScope(access, id, expectedDue, requestId) : undefined;
  return prisma.$transaction(async tx => {
    await tx.farm.update({ where: { id: farmId }, data: { updatedAt: new Date() } });
    const actor = await tx.farmMember.findUnique({ where: { farmId_userId: { farmId, userId: user.id } } });
    if (actor?.status !== 'ACTIVE') throw new TaskCompletionError('Active membership required.', 403);
    if (receiptScope) {
      const receipt = await tx.careCompletion.findFirst({ where: receiptScope, select: { horseId: true } });
      if (receipt) return receipt.horseId;
    }
    const item = await tx.vetItem.findFirst({ where: { id, horse: { farmId } } });
    if (!item) throw new TaskCompletionError('Care task unavailable.', 404);
    if (!item.nextDueDate || item.nextDueDate.toISOString() !== expectedDue) throw new TaskCompletionError('This occurrence was already completed or changed. Refresh to see the current schedule.');
    const completedAt = new Date();
    const nextDueDate = item.intervalDays ? new Date(completedAt.getTime() + item.intervalDays * 86400000) : null;
    const updated = await tx.vetItem.updateMany({ where: { id, updatedAt: item.updatedAt, nextDueDate: item.nextDueDate }, data: { lastDoneDate: completedAt, nextDueDate } });
    if (updated.count !== 1) throw new TaskCompletionError('This task changed. Refresh before completing it.');
    if (item.lastDoneDate && !await tx.careCompletion.findFirst({ where: { careItemId: id } })) {
      await tx.careCompletion.create({ data: { horseId: item.horseId, careItemId: id, completedAt: item.lastDoneDate, itemName: item.itemName, itemType: item.itemType, vetName: item.vetName, notes: item.notes, legacy: true } });
    }
    await tx.careCompletion.create({ data: { horseId: item.horseId, careItemId: id, completedAt, itemName: item.itemName, itemType: item.itemType, vetName: item.vetName, notes: item.notes, completedByName: user.name || user.email, completionRequestId: receiptScope?.completionRequestId, ...details } });
    return item.horseId;
  });
}
