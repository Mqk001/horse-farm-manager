import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getFarmAccess } from '@/lib/farm-access';
import { completionDueDate, completionTaskId, recordCareCompletion, recordFarmCompletion, TaskCompletionError, verifyCareCompletion, verifyFarmCompletion } from '@/lib/task-completion';
import { invalidateTeamRevision } from '@/lib/team-revision';
import { PayloadError } from '@/lib/request-limits';
import { revalidatePath } from 'next/cache';

const kind = z.enum(['care', 'farm']);
const requestId = z.string().uuid();
const scope = { farmId: completionTaskId, requestId };
const completion = z.object({
  kind,
  fields: z.record(z.string().max(10000)),
  farmId: scope.farmId.optional(),
  requestId: scope.requestId.optional(),
}).strict().refine(payload => Boolean(payload.farmId) === Boolean(payload.requestId));
const verification = z.discriminatedUnion('kind', [
  z.object({ ...scope, kind: z.literal('farm'), id: completionTaskId }),
  z.object({ ...scope, kind: z.literal('care'), id: completionTaskId, expectedDueDate: completionDueDate }),
]);

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

function failure(error: unknown) {
  if (error instanceof TaskCompletionError || error instanceof PayloadError) return reply({ error: error.message }, error.status);
  if (error instanceof z.ZodError || error instanceof SyntaxError) return reply({ error: 'Check the task and completion details, then try again.' }, 400);
  console.error('Task completion failed', error instanceof Error ? error.name : 'Unknown error');
  return reply({ error: 'Could not confirm completion.' }, 503);
}

function checkFarm(expected: string | undefined, actual: string) {
  if (expected && expected !== actual) throw new TaskCompletionError('Switch back to the original farm to continue with this task.', 409);
}

export async function GET(request: Request) {
  try {
    const access = await getFarmAccess();
    if ('error' in access) return reply({ error: access.error }, access.status);
    const attempt = verification.parse(Object.fromEntries(new URL(request.url).searchParams));
    checkFarm(attempt.farmId, access.farmId);
    const status = attempt.kind === 'care'
      ? await verifyCareCompletion(attempt.id, attempt.expectedDueDate, attempt.requestId, access)
      : await verifyFarmCompletion(attempt.id, access);
    return reply({ status });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await getFarmAccess();
    if ('error' in access) return reply({ error: access.error }, access.status);
    const payload = completion.parse(await request.json());
    checkFarm(payload.farmId, access.farmId);
    const data = new FormData();
    for (const [key, value] of Object.entries(payload.fields)) data.set(key, value);
    const horseId = payload.kind === 'care' ? await recordCareCompletion(data, access, payload.requestId) : null;
    if (payload.kind === 'farm') await recordFarmCompletion(data, access);
    try {
      invalidateTeamRevision(access.farmId);
      for (const path of ['/dashboard', '/team', '/care', ...(horseId ? ['/horses', `/horses/${horseId}`] : [])]) revalidatePath(path);
    } catch (error) {
      console.error('Completed task views could not be refreshed', error instanceof Error ? error.name : 'Unknown error');
    }
    // Return the durable write result without rendering the entire dashboard.
    return reply({ completed: true });
  } catch (error) {
    return failure(error);
  }
}
