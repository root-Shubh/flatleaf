import { describe, expect, it } from "vitest";
import { detectPage } from "./detect";
import { applyFilter } from "./filters";
import { outputSize, rotate, squareToQuad, warp } from "./geometry";
import { FULL_QUAD, type Quad, type Raster } from "./types";

function raster(width: number, height: number, shade: (x: number, y: number) => number): Raster {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = shade(x, y);
      data.set([v, v, v, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}
const at = (image: Raster, x: number, y: number) => image.data[(y * image.width + x) * 4]!;

describe("geometry", () => {
  const quad: Quad = [
    { x: 10, y: 5 },
    { x: 90, y: 12 },
    { x: 100, y: 80 },
    { x: 2, y: 70 },
  ];

  it("maps the corners of the square onto the corners of the quad", () => {
    const map = squareToQuad(quad);
    const square = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const;
    square.forEach(([u, v], i) => {
      expect(map(u, v).x).toBeCloseTo(quad[i]!.x);
      expect(map(u, v).y).toBeCloseTo(quad[i]!.y);
    });
  });

  it("keeps the whole image unchanged for the full quad", () => {
    const image = raster(8, 6, (x, y) => x * 20 + y);
    const out = warp(image, FULL_QUAD, 100);
    expect([out.width, out.height]).toEqual([8, 6]);
    expect(at(out, 5, 3)).toBe(at(image, 5, 3));
  });

  it("limits the longest side", () => {
    expect(outputSize(FULL_QUAD, 4000, 2000, 1000)).toEqual({ width: 1000, height: 500 });
  });

  it("rotates a quarter turn clockwise, and four turns change nothing", () => {
    const image = raster(3, 2, (x, y) => y * 3 + x);
    const turned = rotate(image, 1);
    expect([turned.width, turned.height]).toEqual([2, 3]);
    expect(at(turned, 1, 0)).toBe(at(image, 0, 0));
    expect(rotate(rotate(turned, 2), 1).data).toEqual(image.data);
    expect(rotate(image, 4)).toBe(image);
  });
});

describe("page detection", () => {
  const inside = (x: number, y: number) => x >= 40 && x <= 260 && y >= 30 && y <= 370;

  it("finds a light sheet on a dark table, just inside its edges", () => {
    const quad = detectPage(raster(300, 400, (x, y) => (inside(x, y) ? 220 : 40)));
    const [left, top, right, bottom] = [
      quad[0].x * 299,
      quad[0].y * 399,
      quad[2].x * 299,
      quad[2].y * 399,
    ];
    expect(left).toBeGreaterThan(40);
    expect(left).toBeLessThan(43);
    expect(top).toBeGreaterThan(30);
    expect(top).toBeLessThan(33);
    expect(right).toBeLessThan(260);
    expect(right).toBeGreaterThan(257);
    expect(bottom).toBeLessThan(370);
    expect(bottom).toBeGreaterThan(367);
  });

  it("ignores a bright patch that is off to one side, such as a window", () => {
    const window = raster(300, 400, (x, y) => (x < 110 && y < 300 ? 240 : 60));
    expect(detectPage(window)).toEqual(FULL_QUAD);
  });

  it("keeps the whole photo when there is no clear page", () => {
    expect(detectPage(raster(300, 400, () => 128))).toEqual(FULL_QUAD);
    const speck = raster(300, 400, (x, y) => (x < 20 && y < 20 ? 255 : 30));
    expect(detectPage(speck)).toEqual(FULL_QUAD);
  });
});

describe("filters", () => {
  // Paper in a shadow that darkens to the right, with a dark stroke across it.
  const shaded = () =>
    raster(200, 100, (x, y) => (y >= 48 && y < 52 ? (230 - x / 2) * 0.25 : 230 - x / 2));

  it("enhance removes the shadow and keeps the writing", () => {
    const out = applyFilter(shaded(), "auto");
    expect(at(out, 10, 10)).toBeGreaterThan(245);
    expect(at(out, 190, 10)).toBeGreaterThan(245);
    expect(at(out, 100, 50)).toBeLessThan(60);
  });

  it("enhance darkens faint ink and sharpens its edge", () => {
    const faint = raster(200, 100, (_, y) => (y >= 45 && y < 55 ? 170 : 225));
    const out = applyFilter(faint, "auto");
    expect(at(out, 100, 50)).toBeLessThan(150);
    expect(at(out, 100, 45)).toBeLessThan(at(out, 100, 50));
    expect(at(out, 100, 20)).toBe(255);
  });

  it("black and white produces only the two values", () => {
    const out = applyFilter(shaded(), "bw");
    expect(new Set(out.data)).toEqual(new Set([0, 255]));
    expect(at(out, 190, 10)).toBe(255);
    expect(at(out, 100, 50)).toBe(0);
  });

  it("original leaves pixels alone until brightness is changed", () => {
    expect(applyFilter(shaded(), "original").data).toEqual(shaded().data);
    const lighter = applyFilter(shaded(), "original", 20, 0);
    expect(at(lighter, 100, 10)).toBe(at(shaded(), 100, 10) + 20);
  });
});
