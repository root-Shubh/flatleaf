import { degrees, PDFDocument, rgb, BlendMode } from "pdf-lib";

/** Something put on top of a page. Position and size are fractions of the page as it is shown. */
export interface Mark {
  id: string;
  type: "image" | "highlight" | "cover";
  x: number;
  y: number;
  w: number;
  h: number;
  /** A PNG data address, for text and signatures. */
  png?: string;
  /** Kept so that typed text can be changed later. */
  text?: { value: string; color: string; bold: boolean };
}

/** One page of the result: where it comes from, how far it was turned and what is on it. */
export interface EditPage {
  id: string;
  doc: number;
  index: number;
  /** Extra clockwise quarter turns, 0 to 3. */
  turns: number;
  marks: Mark[];
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where to draw a rectangle given on the shown page, in the page's own coordinates. \`rotation\` is
 * the clockwise angle the viewer turns the page by. PDF coordinates start at the bottom left.
 */
export function place(
  box: Box,
  rotation: number,
  rect: { x: number; y: number; w: number; h: number },
) {
  const turned = rotation % 180 !== 0;
  const shownWidth = turned ? box.height : box.width;
  const shownHeight = turned ? box.width : box.height;
  // The bottom left corner of the rectangle as it is shown, measured from the top left.
  const u = rect.x * shownWidth;
  const v = (rect.y + rect.h) * shownHeight;
  const [x, y] =
    rotation === 90
      ? [v, u]
      : rotation === 180
        ? [box.width - u, v]
        : rotation === 270
          ? [box.width - v, box.height - u]
          : [u, box.height - v];
  return {
    x: box.x + x,
    y: box.y + y,
    width: rect.w * shownWidth,
    height: rect.h * shownHeight,
    rotate: rotation,
  };
}

/**
 * Moves marks along when their page turns a quarter clockwise. \`aspect\` is width over height of the
 * page before the turn. Areas turn with the page; text and signatures stay upright.
 */
export function turnMarks(marks: Mark[], aspect: number): Mark[] {
  return marks.map((mark) => {
    const x = 1 - (mark.y + mark.h / 2);
    const y = mark.x + mark.w / 2;
    const w = mark.type === "image" ? mark.w * aspect : mark.h;
    const h = mark.type === "image" ? mark.h / aspect : mark.w;
    return { ...mark, x: x - w / 2, y: y - h / 2, w, h };
  });
}

/** Opens a PDF for editing, with a readable message when that is not possible. */
export async function openForEdit(bytes: Uint8Array) {
  try {
    return await PDFDocument.load(bytes);
  } catch (error) {
    throw new Error(
      /encrypt/i.test(String(error))
        ? "This PDF is password protected, so it cannot be edited."
        : "This file could not be read as a PDF.",
      { cause: error },
    );
  }
}

/** Builds a new PDF from pages of the given documents. The originals are not changed. */
export async function buildEdited(sources: Uint8Array[], pages: EditPage[], title: string) {
  if (pages.length === 0) throw new Error("A PDF needs at least one page.");
  const out = await PDFDocument.create();
  const loaded = new Map<number, PDFDocument>();
  const copies = [];
  // Pages of one document are copied together, so shared fonts and images are stored once.
  for (const doc of new Set(pages.map((p) => p.doc))) {
    loaded.set(doc, await openForEdit(sources[doc]!));
    const wanted = pages.filter((p) => p.doc === doc);
    const copied = await out.copyPages(
      loaded.get(doc)!,
      wanted.map((p) => p.index),
    );
    copies.push(...wanted.map((p, i) => [p.id, copied[i]!] as const));
  }
  const byId = new Map(copies);
  for (const page of pages) {
    const target = out.addPage(byId.get(page.id)!);
    const rotation = (((target.getRotation().angle + page.turns * 90) % 360) + 360) % 360;
    target.setRotation(degrees(rotation));
    for (const mark of page.marks) {
      const at = place(target.getCropBox(), rotation, mark);
      const options = { ...at, rotate: degrees(at.rotate) };
      if (mark.type === "image") {
        target.drawImage(await out.embedPng(mark.png!), options);
      } else if (mark.type === "cover") {
        target.drawRectangle({ ...options, color: rgb(1, 1, 1) });
      } else {
        target.drawRectangle({ ...options, color: rgb(1, 0.9, 0), blendMode: BlendMode.Multiply });
      }
    }
  }
  out.setTitle(title);
  out.setProducer("Flatleaf");
  return (await out.save()) as Uint8Array<ArrayBuffer>;
}
