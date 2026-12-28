import { detectPage } from "./detect";
import { applyFilter } from "./filters";
import { rotate, warp } from "./geometry";
import type { Edits, Quad, Raster } from "./types";

/** Longest side kept from a photo. About 300 dpi on A4, so small print stays sharp. */
export const SOURCE_SIDE = 3500;

function canvasFor(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This device cannot edit images.");
  return { canvas, context };
}

async function drawn(blob: Blob, maxSide: number) {
  const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const result = canvasFor(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  result.context.imageSmoothingQuality = "high";
  result.context.drawImage(bitmap, 0, 0, result.canvas.width, result.canvas.height);
  bitmap.close();
  return result;
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The image could not be encoded."))),
      "image/jpeg",
      quality,
    ),
  );

/** Normalises a photo (orientation, size) and finds the page in it. */
export async function prepare(photo: Blob): Promise<{ source: Blob; quad: Quad }> {
  const full = await drawn(photo, SOURCE_SIDE);
  const source = await toJpeg(full.canvas, 0.95);
  const small = await drawn(source, 400);
  const { width, height } = small.canvas;
  const quad = detectPage(small.context.getImageData(0, 0, width, height));
  return { source, quad };
}

let decoded: { source: Blob; raster: Raster } | undefined;

/** The pixels of a photo. The last one is kept, because the editor renders it again and again. */
async function pixelsOf(source: Blob): Promise<Raster> {
  if (decoded?.source !== source) {
    const input = await drawn(source, SOURCE_SIDE);
    const { width, height } = input.canvas;
    decoded = { source, raster: input.context.getImageData(0, 0, width, height) };
  }
  return decoded.raster;
}

/** Produces the finished page: flattened, filtered and rotated. */
export async function render(source: Blob, edits: Edits, maxSide: number) {
  const flat = warp(await pixelsOf(source), edits.quad, maxSide);
  applyFilter(flat, edits.filter, edits.brightness, edits.contrast);
  const page = rotate(flat, edits.turns);
  const output = canvasFor(page.width, page.height);
  const pixels = output.context.createImageData(page.width, page.height);
  pixels.data.set(page.data);
  output.context.putImageData(pixels, 0, 0);
  return { blob: await toJpeg(output.canvas, 0.9), width: page.width, height: page.height };
}
