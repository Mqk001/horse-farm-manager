export const FARM_ZONE_KINDS = ['PADDOCK', 'PASTURE', 'STALL', 'BARN', 'ARENA', 'GATE', 'ROUTE', 'WATER_POINT', 'SERVICE_AREA'] as const;
export const FARM_ZONE_STATUSES = ['OPEN', 'MAINTENANCE', 'CLOSED'] as const;
export const FARM_MAP_ZONE_LIMIT = 48;
export const FARM_MAP_IMAGE_INPUT_LIMIT = 2 * 1024 * 1024;
export const FARM_MAP_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const FARM_MAP_IMAGE_BACKGROUND = '#182519';
export type FarmMapImageFit = 'contain' | 'cover';

export type FarmMapZone = {
  id: string;
  name: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  capacity: number | null;
  status: string;
  notes: string | null;
  horseIds: string[];
  taskIds: string[];
};

export type FarmMap = {
  version: number;
  imageUrl: string | null;
  updatedAt: string;
  zones: FarmMapZone[];
};
