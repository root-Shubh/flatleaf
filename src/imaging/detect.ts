import { FULL_QUAD, type Point, type Quad, type Raster } from "./types";

/** Share of the way each corner moves towards the centre. */
const INSET = 0.008;

/** Otsu's threshold: the grey level that best separates the two groups of pixels. */
function otsu(gray: Uint8Array) {
  const histogram = new Array<number>(256).fill(0);
  for (const v of gray) histogram[v]!++;
  const total = gray.reduce((a, v) => a + v, 0);
  let below = 0;
  let belowSum = 0;
  let best = 0;
  let bestScore = -1;
  for (let t = 0; t < 256; t++) {
    below += histogram[t]!;
    belowSum += t * histogram[t]!;
    const above = gray.length - below;
    if (below === 0 || above === 0) continue;
    const diff = belowSum / below - (total - belowSum) / above;
    const score = below * above * diff * diff;
    if (score > bestScore) [best, bestScore] = [t, score];
  }
  return best;
}

/** Whether a point is inside a convex quad whose corners run clockwise on screen. */
function contains(corners: Point[], point: Point) {
  return corners.every((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) >= 0;
  });
}

function area(points: Point[]) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/**
 * Finds a sheet of paper that is lighter than its background: the largest bright region and its
 * four extreme points. Returns the whole image when nothing convincing is found, so no detail is
 * ever cut off by a bad guess. Pass a small image (about 400 px).
 */
export function detectPage(image: Raster): Quad {
  const { width, height, data } = image;
  if (width < 16 || height < 16) return FULL_QUAD;
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
  }
  const threshold = otsu(gray);
  const seen = new Uint8Array(gray.length);
  const stack = new Int32Array(gray.length);
  let best: { size: number; corners: Point[] } | null = null;

  for (let start = 0; start < gray.length; start++) {
    if (seen[start] || gray[start]! <= threshold) continue;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    let size = 0;
    const corners: Point[] = [];
    const scores = [Infinity, -Infinity, -Infinity, Infinity];
    while (top > 0) {
      const i = stack[--top]!;
      const x = i % width;
      const y = (i - x) / width;
      size++;
      // Top left has the least x+y, top right the most x-y, then the opposite pair.
      if (x + y < scores[0]!) [scores[0], corners[0]] = [x + y, { x, y }];
      if (x - y > scores[1]!) [scores[1], corners[1]] = [x - y, { x, y }];
      if (x + y > scores[2]!) [scores[2], corners[2]] = [x + y, { x, y }];
      if (x - y < scores[3]!) [scores[3], corners[3]] = [x - y, { x, y }];
      const neighbours = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width];
      for (const n of neighbours) {
        if (n < 0 || n >= gray.length || seen[n] || gray[n]! <= threshold) continue;
        seen[n] = 1;
        stack[top++] = n;
      }
    }
    if (!best || size > best.size) best = { size, corners };
  }

  if (!best) return FULL_QUAD;
  const quadArea = area(best.corners);
  const share = quadArea / (width * height);
  const filled = best.size / Math.max(1, quadArea);
  if (share < 0.15 || share > 0.97 || filled < 0.65 || filled > 1.3) return FULL_QUAD;
  // Someone scanning a page points at it, so a bright patch off to one side is something else.
  if (!contains(best.corners, { x: width / 2, y: height / 2 })) return FULL_QUAD;
  const middle = {
    x: best.corners.reduce((sum, p) => sum + p.x, 0) / 4,
    y: best.corners.reduce((sum, p) => sum + p.y, 0) / 4,
  };
  return best.corners.map((p) => ({
    x: (p.x + (middle.x - p.x) * INSET) / (width - 1),
    y: (p.y + (middle.y - p.y) * INSET) / (height - 1),
  })) as Quad;
}
