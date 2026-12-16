import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { getFarmAccess } from '@/lib/farm-access';
import { FarmMapError, farmMapImageUrl, lockFarmMap } from '@/lib/farm-map-data';
import { normalizeFarmMapImage } from '@/lib/farm-map-image';
import { FARM_MAP_IMAGE_INPUT_LIMIT, FARM_MAP_IMAGE_TYPES } from '@/lib/farm-map-types';
import { canManageFarm } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
import { boundedBody, PayloadError } from '@/lib/request-limits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body: object, status = 200) => NextResponse.json(body, { status, headers });

export async function GET(request: Request) {
  const access = await getFarmAccess();
  if ('error' in access) return respond({ error: access.error }, access.status);
  const url = new URL(request.url);
  const version = url.searchParams.get('v');
  if (url.searchParams.get('farmId') !== access.farmId || !version || !/^[a-f0-9]{20}$/.test(version)) {
    return new Response(null, { status: 404, headers });
  }
  const image = await prisma.farmMapImage.findFirst({ where: { farmId: access.farmId, version }, select: { data: true } });
  if (!image) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(image.data), {
    headers: { ...headers, 'Content-Type': 'image/webp', 'Content-Length': String(image.data.length) },
  });
}

async function changeImage(request: Request, remove: boolean) {
  try {
    const access = await getFarmAccess();
    if ('error' in access) return respond({ error: access.error }, access.status);
    if (!canManageFarm(access.membership.role)) return respond({ error: 'Only active farm managers can edit the map image.' }, 403);
    const url = new URL(request.url);
    if (url.searchParams.get('farmId') !== access.farmId) return respond({ error: 'The active farm changed. Open its map before editing.' }, 409);
    const versionParam = url.searchParams.get('expectedVersion') ?? '';
    const expectedVersion = Number(versionParam);
    if (!/^\d{1,10}$/.test(versionParam) || expectedVersion >= 2147483647 || (remove && !expectedVersion)) {
      return respond({ error: 'Open the current farm map before changing its image.' }, 400);
    }

    let image: Awaited<ReturnType<typeof normalizeFarmMapImage>> | null = null;
    if (!remove) {
      const fit = url.searchParams.get('fit') ?? 'cover';
      if (fit !== 'contain' && fit !== 'cover') return respond({ error: 'Choose how the image should fit the map.' }, 400);
      const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
      if (!FARM_MAP_IMAGE_TYPES.includes(contentType)) return respond({ error: 'Choose a JPEG, PNG, or WebP image.' }, 415);
      const input = await boundedBody(request, FARM_MAP_IMAGE_INPUT_LIMIT);
      try { image = await normalizeFarmMapImage(input, contentType, fit); }
      catch { return respond({ error: 'Could not read this image. Choose a still JPEG, PNG, or WebP under 2 MiB and 12 megapixels.' }, 400); }
    }

    const { farmId, membership } = access;
    const layout = await prisma.$transaction(async tx => {
      await lockFarmMap(tx, farmId, membership.id, expectedVersion);
      const saved = await tx.farmLayout.upsert({
        where: { farmId }, create: { farmId }, update: { version: { increment: 1 } }, select: { version: true },
      });
      if (image) await tx.farmMapImage.upsert({ where: { farmId }, create: { farmId, ...image }, update: image });
      else await tx.farmMapImage.deleteMany({ where: { farmId } });
      return saved;
    });
    revalidatePath('/dashboard');
    revalidatePath('/farm-map');
    return respond({ ...layout, imageUrl: image ? farmMapImageUrl(farmId, image.version) : null });
  } catch (error) {
    if (error instanceof FarmMapError || error instanceof PayloadError) return respond({ error: error.message }, error.status);
    console.error('Farm map image update failed', error instanceof Error ? error.name : 'Unknown error');
    return respond({ error: 'Could not confirm the image change. Check the published map before trying again.' }, 503);
  }
}

export function PUT(request: Request) { return changeImage(request, false); }
export function DELETE(request: Request) { return changeImage(request, true); }
