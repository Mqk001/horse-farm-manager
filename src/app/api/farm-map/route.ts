import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { getFarmAccess } from '@/lib/farm-access';
import { FarmMapError, farmMapInput, publishFarmMap } from '@/lib/farm-map-data';
import { canManageFarm } from '@/lib/permissions';

export async function PUT(request: Request) {
  const respond = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
  try {
    const access = await getFarmAccess();
    if ('error' in access) return respond({ error: access.error }, access.status);
    if (!canManageFarm(access.membership.role)) return respond({ error: 'Only active farm managers can edit the map.' }, 403);

    const input = farmMapInput.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return respond({ error: 'Check zone names, map boundaries, capacity, and linked work before publishing again.' }, 400);
    }
    if (input.data.farmId !== access.farmId) return respond({ error: 'The active farm changed. Open its map before editing.' }, 409);
    const published = await publishFarmMap(input.data, access.membership.id);
    for (const path of ['/dashboard', '/farm-map', '/horses', '/care', '/team']) revalidatePath(path);
    return respond(published);
  } catch (error) {
    if (error instanceof FarmMapError) return respond({ error: error.message }, error.status);
    console.error('Farm map publish failed', error instanceof Error ? error.name : 'Unknown error');
    return respond({ error: 'Could not confirm publication. Check the published map before trying again.' }, 503);
  }
}
