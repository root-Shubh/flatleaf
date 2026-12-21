import type { Point, Quad, Raster } from "./types";

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Size of the flattened page: the longer of each pair of opposite edges, capped at maxSide. */
export function outputSize(quad: Quad, width: number, height: number, maxSide: number) {
  const [tl, tr, br, bl] = quad.map((p) => ({ x: p.x * width, y: p.y * height })) as Quad;
  const w = Math.max(distance(tl, tr), distance(bl, br));
  const h = Math.max(distance(tl, bl), distance(tr, br));
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/** Perspective mapping from the unit square onto the quad (Heckbert's closed form). */
export function squareToQuad(quad: Quad) {
  const [p0, p1, p2, p3] = quad;
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = det === 0 ? 0 : (sx * dy2 - dx2 * sy) / det;
  const h = det === 0 ? 0 : (dx1 * sy - sx * dy1) / det;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  return (u: number, v: number): Point => {
    const w = g * u + h * v + 1;
    return { x: (a * u + b * v + p0.x) / w, y: (d * u + e * v + p0.y) / w };
  };
}

/** Cuts the quad out of the source and flattens it, with bilinear sampling. */
export function warp(source: Raster, quad: Quad, maxSide: number): Raster {
  const size = outputSize(quad, source.width, source.height, maxSide);
  const corners = quad.map((p) => ({
    x: p.x * (source.width - 1),
    y: p.y * (source.height - 1),
  })) as Quad;
  const map = squareToQuad(corners);
  const out = new Uint8ClampedArray(size.width * size.height * 4);
  const src = source.data;
  const maxX = source.width - 1;
  const maxY = source.height - 1;
  const stepX = size.width > 1 ? 1 / (size.width - 1) : 0;
  const stepY = size.height > 1 ? 1 / (size.height - 1) : 0;
  let o = 0;
  for (let y = 0; y < size.height; y++) {
    for (let x = 0; x < size.width; x++) {
      const p = map(x * stepX, y * stepY);
      const px = p.x < 0 ? 0 : p.x > maxX ? maxX : p.x;
      const py = p.y < 0 ? 0 : p.y > maxY ? maxY : p.y;
      const x0 = px | 0;
      const y0 = py | 0;
      const fx = px - x0;
      const fy = py - y0;
      const i = (y0 * source.width + x0) * 4;
      const right = x0 < maxX ? 4 : 0;
      const down = y0 < maxY ? source.width * 4 : 0;
      for (let c = 0; c < 3; c++) {
        const top = src[i + c]! * (1 - fx) + src[i + right + c]! * fx;
        const bottom = src[i + down + c]! * (1 - fx) + src[i + down + right + c]! * fx;
        out[o + c] = top * (1 - fy) + bottom * fy;
      }
      out[o + 3] = 255;
      o += 4;
    }
  }
  return { width: size.width, height: size.height, data: out };
}

/** Rotates clockwise by quarter turns. */
export function rotate(source: Raster, turns: number): Raster {
  const t = ((turns % 4) + 4) % 4;
  if (t === 0) return source;
  const width = t === 2 ? source.width : source.height;
  const height = t === 2 ? source.height : source.width;
  const out = new Uint8ClampedArray(width * height * 4);
  const pixels = source.width * source.height;
  const from = new Uint32Array(source.data.buffer, source.data.byteOffset, pixels);
  const to = new Uint32Array(out.buffer);
  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      let dx: number;
      let dy: number;
      if (t === 1) [dx, dy] = [source.height - 1 - y, x];
      else if (t === 2) [dx, dy] = [source.width - 1 - x, source.height - 1 - y];
      else [dx, dy] = [y, source.width - 1 - x];
      to[dy * width + dx] = from[y * source.width + x]!;
    }
  }
  return { width, height, data: out };
}
