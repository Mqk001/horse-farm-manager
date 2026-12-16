import type { FarmMapZone } from './farm-map-types';

export type MapPoint = { x: number; y: number };
export type MapRectangle = Pick<FarmMapZone, 'x' | 'y' | 'width' | 'height'>;

const minSize = 3;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(value * 10) / 10));
}

export function mapPoint(clientX: number, clientY: number, bounds: DOMRect): MapPoint {
  return {
    x: clamp((clientX - bounds.left) / bounds.width * 100, 0, 100),
    y: clamp((clientY - bounds.top) / bounds.height * 100, 0, 100),
  };
}

export function moveMapRectangle(rectangle: MapRectangle, delta: MapPoint): MapRectangle {
  const { x, y, width, height } = rectangle;
  return { x: clamp(x + delta.x, 0, 100 - width), y: clamp(y + delta.y, 0, 100 - height), width, height };
}

export function resizeMapRectangle(rectangle: MapRectangle, delta: MapPoint): MapRectangle {
  const { x, y, width, height } = rectangle;
  return { x, y, width: clamp(width + delta.x, minSize, 100 - x), height: clamp(height + delta.y, minSize, 100 - y) };
}

export function drawMapRectangle(start: MapPoint, end: MapPoint): MapRectangle | null {
  const width = Math.round(Math.abs(end.x - start.x) * 10) / 10;
  const height = Math.round(Math.abs(end.y - start.y) * 10) / 10;
  if (width < minSize || height < minSize) return null;
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  return { x, y, width: Math.min(width, 100 - x), height: Math.min(height, 100 - y) };
}

export function sameMapRectangle(a: MapRectangle, b: MapRectangle) {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

export function mapRectanglesOverlap(a: MapRectangle, b: MapRectangle) {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return width * height > Math.min(a.width * a.height, b.width * b.height) * 0.6;
}
