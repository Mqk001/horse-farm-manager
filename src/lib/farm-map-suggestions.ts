import { mapRectanglesOverlap, type MapRectangle } from './farm-map-geometry';

const columns = 40;
const rows = 25;
const cellSize = 4;
const imageWidth = columns * cellSize;
const imageHeight = rows * cellSize;

const features = {
  roof: { label: 'Possible building', kind: 'BARN', minCells: 4, maxArea: 14, minDensity: 0.65 },
  grass: { label: 'Grassy open area', kind: 'PASTURE', minCells: 16, maxArea: 60, minDensity: 0.6 },
  sand: { label: 'Bare ground', kind: 'ARENA', minCells: 12, maxArea: 35, minDensity: 0.6 },
} as const;

type Feature = keyof typeof features;
export type FarmMapSuggestion = MapRectangle & { id: string; label: string; kind: 'BARN' | 'PASTURE' | 'ARENA' };

function classifyCell(data: Uint8ClampedArray, column: number, row: number): Feature | undefined {
  let roof = 0;
  let grass = 0;
  let sand = 0;
  let sum = 0;
  let sumSquares = 0;
  const area = cellSize * cellSize;

  for (let y = row * cellSize; y < (row + 1) * cellSize; y++) {
    for (let x = column * cellSize; x < (column + 1) * cellSize; x++) {
      const offset = (y * imageWidth + x) * 4;
      const [red, green, blue, alpha] = [data[offset], data[offset + 1], data[offset + 2], data[offset + 3]];
      if (alpha < 240) continue;
      const light = 0.25 * red + 0.6 * green + 0.15 * blue;
      sum += light;
      sumSquares += light * light;

      const saturation = Math.max(red, green, blue) - Math.min(red, green, blue);
      if ((light >= 150 && saturation < 34) || (light >= 82 && blue >= red + 10 && blue >= green && saturation < 60)) roof++;
      else if (green >= red - 5 && green >= blue + 12 && light >= 48 && light <= 205) grass++;
      else if (red >= green + 7 && green >= blue + 7 && light >= 85 && light <= 220) sand++;
    }
  }

  const contrast = Math.sqrt(Math.max(0, sumSquares / area - (sum / area) ** 2));
  if (contrast > 25) return undefined;
  if (roof >= area * 0.75) return 'roof';
  if (grass >= area * 0.625) return 'grass';
  if (sand >= area * 0.7) return 'sand';
}

function connectedCells(grid: (Feature | undefined)[][], x: number, y: number, feature: Feature) {
  const cells = [{ x, y }];
  grid[y][x] = undefined;
  for (let index = 0; index < cells.length; index++) {
    const { x, y } = cells[index];
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (grid[ny]?.[nx] !== feature) continue;
      grid[ny][nx] = undefined;
      cells.push({ x: nx, y: ny });
    }
  }
  return cells;
}

function nearlySameArea(a: MapRectangle, b: MapRectangle) {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return width * height > Math.max(a.width * a.height, b.width * b.height) * 0.6;
}

export function findFarmMapSuggestions(data: Uint8ClampedArray): FarmMapSuggestion[] {
  const grid = Array.from({ length: rows }, (_, y) => Array.from({ length: columns }, (_, x) => classifyCell(data, x, y)));
  const candidates: { suggestion: FarmMapSuggestion; score: number }[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const feature = grid[y][x];
      if (!feature) continue;
      const cells = connectedCells(grid, x, y, feature);
      const { label, kind, minCells, maxArea, minDensity } = features[feature];
      if (cells.length < minCells) continue;
      const left = Math.min(...cells.map(cell => cell.x));
      const top = Math.min(...cells.map(cell => cell.y));
      const wide = Math.max(...cells.map(cell => cell.x)) - left + 1;
      const high = Math.max(...cells.map(cell => cell.y)) - top + 1;
      const width = wide * 100 / columns;
      const height = high * 100 / rows;
      const density = cells.length / (wide * high);
      const aspect = wide / high;
      if (wide < 2 || high < 2 || density < minDensity || width * height / 100 > maxArea || aspect > 4 || aspect < 0.25) continue;

      candidates.push({
        suggestion: { id: `${feature}-${x}-${y}`, label, kind, x: left * 100 / columns, y: top * 100 / rows, width, height },
        score: density * Math.sqrt(cells.length) / Math.sqrt(minCells),
      });
    }
  }

  // A pasture's outline usually encloses the barns and arenas on it. Only drop a candidate
  // when it repeats an area of the same kind, or covers nearly the same ground as another.
  const result: FarmMapSuggestion[] = [];
  for (const { suggestion } of candidates.sort((a, b) => b.score - a.score)) {
    if (!result.some(match => match.kind === suggestion.kind ? mapRectanglesOverlap(match, suggestion) : nearlySameArea(match, suggestion))) result.push(suggestion);
    if (result.length === 6) break;
  }
  return result;
}

export async function analyzeFarmMapImage(image: HTMLImageElement) {
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = imageWidth;
  canvas.height = imageHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image analysis is unavailable.');
  context.drawImage(image, 0, 0, imageWidth, imageHeight);
  return findFarmMapSuggestions(context.getImageData(0, 0, imageWidth, imageHeight).data);
}
