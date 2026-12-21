export type PageSize = "fit" | "a4" | "letter";

export interface PageImage {
  /** JPEG bytes, three colour channels. */
  jpeg: Uint8Array;
  width: number;
  height: number;
}

const SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const;

/** Page and image rectangle in points. The page turns to match the image. */
export function layout(width: number, height: number, size: PageSize) {
  if (size === "fit") {
    const scale = SIZES.a4[1] / Math.max(width, height);
    const w = width * scale;
    const h = height * scale;
    return { pageWidth: w, pageHeight: h, x: 0, y: 0, width: w, height: h };
  }
  const [short, long] = SIZES[size];
  const [pageWidth, pageHeight] = width > height ? [long, short] : [short, long];
  const scale = Math.min(pageWidth / width, pageHeight / height);
  const w = width * scale;
  const h = height * scale;
  return {
    pageWidth,
    pageHeight,
    x: (pageWidth - w) / 2,
    y: (pageHeight - h) / 2,
    width: w,
    height: h,
  };
}

/** UTF-16BE with a byte order mark, so any title survives. */
const hex = (text: string) =>
  "FEFF" +
  Array.from({ length: text.length }, (_, i) =>
    text.charCodeAt(i).toString(16).padStart(4, "0"),
  ).join("");

const num = (value: number) => Number(value.toFixed(2)).toString();

/** Writes a PDF with one JPEG per page. The JPEG bytes are stored as they are, with no loss. */
export function buildPdf(pages: PageImage[], size: PageSize, title: string) {
  if (pages.length === 0) throw new Error("A PDF needs at least one page.");
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = length;
    write(`${id} 0 obj\n${body}\n`);
    if (stream) {
      write("stream\n");
      write(stream);
      write("\nendstream\n");
    }
    write("endobj\n");
  };

  // The second line marks the file as binary.
  write("%PDF-1.4\n");
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // 1 catalog, 2 page tree, 3 info, then page, content and image for each page.
  const kids = pages.map((_, i) => `${4 + i * 3} 0 R`).join(" ");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`);
  object(3, `<< /Title <${hex(title)}> /Producer (Flatleaf) >>`);
  pages.forEach((page, i) => {
    const id = 4 + i * 3;
    const box = layout(page.width, page.height, size);
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(box.pageWidth)} ${num(box.pageHeight)}] ` +
        `/Resources << /XObject << /P ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
    );
    const content = encoder.encode(
      `q ${num(box.width)} 0 0 ${num(box.height)} ${num(box.x)} ${num(box.y)} cm /P Do Q`,
    );
    object(id + 1, `<< /Length ${content.length} >>`, content);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>`,
      page.jpeg,
    );
  });

  const xref = length;
  const count = offsets.length;
  write(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) {
    write(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  write(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** A safe file name ending in .pdf. */
export function pdfFileName(name: string) {
  const clean = name
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.pdf$/i, "")
    .replace(/^[. ]+/, "")
    .slice(0, 80)
    .trim();
  return `${clean || "Scan"}.pdf`;
}
