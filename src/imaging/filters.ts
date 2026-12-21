import type { FilterName, Raster } from "./types";

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/**
 * Estimates the paper colour across the page: the bright end of each tile, smoothed. Dividing by it
 * removes shadows and uneven light without losing fine strokes.
 */
function paperLight(image: Raster) {
  const tile = Math.max(8, Math.round(Math.max(image.width, image.height) / 48));
  const cols = Math.ceil(image.width / tile);
  const rows = Math.ceil(image.height / tile);
  const raw = new Float32Array(cols * rows * 3);
  const histogram = new Uint32Array(256);
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      for (let c = 0; c < 3; c++) {
        histogram.fill(0);
        let count = 0;
        for (let y = ty * tile; y < Math.min(image.height, (ty + 1) * tile); y += 2) {
          for (let x = tx * tile; x < Math.min(image.width, (tx + 1) * tile); x += 2) {
            const value = image.data[(y * image.width + x) * 4 + c]!;
            histogram[value] = histogram[value]! + 1;
            count++;
          }
        }
        let seen = 0;
        let level = 255;
        while (level > 0 && seen + histogram[level]! <= count * 0.1) seen += histogram[level--]!;
        raw[(ty * cols + tx) * 3 + c] = level;
      }
    }
  }
  // Take the brightest neighbour, then average, so a tile full of ink borrows the paper around it.
  const spread = (input: Float32Array, pick: (values: number[]) => number) => {
    const result = new Float32Array(input.length);
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        for (let c = 0; c < 3; c++) {
          const values: number[] = [];
          for (let y = Math.max(0, ty - 1); y <= Math.min(rows - 1, ty + 1); y++) {
            for (let x = Math.max(0, tx - 1); x <= Math.min(cols - 1, tx + 1); x++) {
              values.push(input[(y * cols + x) * 3 + c]!);
            }
          }
          result[(ty * cols + tx) * 3 + c] = pick(values);
        }
      }
    }
    return result;
  };
  const grid = spread(
    spread(raw, (v) => Math.max(...v)),
    (v) => v.reduce((a, b) => a + b, 0) / v.length,
  );
  return (x: number, y: number, c: number) => {
    const gx = Math.min(cols - 1, Math.max(0, x / tile - 0.5));
    const gy = Math.min(rows - 1, Math.max(0, y / tile - 0.5));
    const x0 = gx | 0;
    const y0 = gy | 0;
    const x1 = Math.min(cols - 1, x0 + 1);
    const y1 = Math.min(rows - 1, y0 + 1);
    const fx = gx - x0;
    const fy = gy - y0;
    const at = (cx: number, cy: number) => grid[(cy * cols + cx) * 3 + c]!;
    return (
      (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) +
      (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy
    );
  };
}

function enhance(image: Raster) {
  const light = paperLight(image);
  const { data, width, height } = image;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const flat = (data[i + c]! * 255) / Math.max(64, light(x, y, c));
        // Darken ink slightly and let near-white paper become white.
        data[i + c] = ((flat - 30) * 255) / 205;
      }
    }
  }
}

function grayscale(image: Raster) {
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const value = luma(data[i]!, data[i + 1]!, data[i + 2]!);
    data[i] = data[i + 1] = data[i + 2] = value;
  }
}

/** Adaptive threshold against the local mean, using an integral image. */
function blackAndWhite(image: Raster) {
  const { data, width, height } = image;
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = luma(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
  }
  const stride = width + 1;
  const sum = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x]!;
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1]! + row;
    }
  }
  const radius = Math.max(7, Math.round(Math.max(width, height) / 80));
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius);
    const bottom = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - radius);
      const right = Math.min(width, x + radius + 1);
      const total =
        sum[bottom * stride + right]! -
        sum[top * stride + right]! -
        sum[bottom * stride + left]! +
        sum[top * stride + left]!;
      const mean = total / ((bottom - top) * (right - left));
      const value = gray[y * width + x]!;
      // The fixed floor keeps large solid areas black.
      const out = value < 70 || value < mean * 0.85 ? 0 : 255;
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = out;
    }
  }
}

/** Applies the filter, then brightness and contrast (-100 to 100). Changes the image in place. */
export function applyFilter(image: Raster, filter: FilterName, brightness = 0, contrast = 0) {
  if (filter === "auto") enhance(image);
  if (filter === "gray") {
    enhance(image);
    grayscale(image);
  }
  if (filter === "bw") blackAndWhite(image);
  if (brightness !== 0 || contrast !== 0) {
    const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
    const table = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) table[v] = factor * (v - 128) + 128 + brightness;
    const { data } = image;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = table[data[i]!]!;
      data[i + 1] = table[data[i + 1]!]!;
      data[i + 2] = table[data[i + 2]!]!;
    }
  }
  return image;
}
