export interface Raster {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface Point {
  x: number;
  y: number;
}

/** Page corners as fractions of the image: top left, top right, bottom right, bottom left. */
export type Quad = [Point, Point, Point, Point];

export type FilterName = "auto" | "original" | "gray" | "bw";

export interface Edits {
  quad: Quad;
  filter: FilterName;
  brightness: number;
  contrast: number;
  /** Clockwise quarter turns, 0 to 3. */
  turns: number;
}

export const FULL_QUAD: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export const defaultEdits = (quad: Quad = FULL_QUAD): Edits => ({
  quad,
  filter: "auto",
  brightness: 0,
  contrast: 0,
  turns: 0,
});
