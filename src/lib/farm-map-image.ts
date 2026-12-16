import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { FARM_MAP_IMAGE_BACKGROUND, FARM_MAP_IMAGE_INPUT_LIMIT, FARM_MAP_IMAGE_TYPES, type FarmMapImageFit } from './farm-map-types';

export async function normalizeFarmMapImage(input: Uint8Array, contentType: string, fit: FarmMapImageFit = 'cover') {
  if (!input.length || input.length > FARM_MAP_IMAGE_INPUT_LIMIT || !FARM_MAP_IMAGE_TYPES.includes(contentType)) {
    throw new Error('Choose a JPEG, PNG, or WebP image under 2 MiB.');
  }
  const image = sharp(input, { failOn: 'warning', limitInputPixels: 12_000_000 }).timeout({ seconds: 5 });
  const metadata = await image.metadata();
  if ('image/' + metadata.format !== contentType || (metadata.pages ?? 1) > 1) throw new Error('Choose a still JPEG, PNG, or WebP image.');
  // Keep the coordinate grid fixed and strip uploaded metadata before storing.
  const data = await image.rotate().resize(1600, 1000, { fit, background: FARM_MAP_IMAGE_BACKGROUND })
    .flatten({ background: FARM_MAP_IMAGE_BACKGROUND }).webp({ quality: 78 }).toBuffer();
  if (data.length > 768 * 1024) throw new Error('The processed image is too detailed.');
  return { data, version: createHash('sha256').update(data).digest('hex').slice(0, 20) };
}
