/** Draws text to a transparent PNG, so any language and emoji look the same in every PDF reader. */
export function textImage(value: string, color: string, bold: boolean) {
  const size = 96;
  const font = `${bold ? "700 " : ""}${size}px sans-serif`;
  const lines = value.split("\n");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  context.font = font;
  canvas.width = Math.ceil(Math.max(1, ...lines.map((l) => context.measureText(l).width))) + 16;
  canvas.height = Math.ceil(lines.length * size * 1.25);
  context.font = font;
  context.fillStyle = color;
  context.textBaseline = "middle";
  lines.forEach((line, i) => context.fillText(line, 8, size * 1.25 * (i + 0.5)));
  return {
    png: canvas.toDataURL("image/png"),
    /** Width over height. */
    aspect: canvas.width / canvas.height,
    lines: lines.length,
  };
}
