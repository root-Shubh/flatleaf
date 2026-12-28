import { prepare, render } from "../imaging/browser";
import { defaultEdits, type Edits } from "../imaging/types";
import { buildPdf, type PageImage } from "./pdf";

/** Longest side of an added page: sharp in print without filling the memory. */
const SIDE = 2600;

async function pageImage(source: Blob, edits: Edits): Promise<PageImage> {
  const out = await render(source, edits, SIDE);
  return {
    jpeg: new Uint8Array(await out.blob.arrayBuffer()),
    width: out.width,
    height: out.height,
  };
}

/** New photos, with the page found and enhanced, as a PDF. */
export async function pdfFromPhotos(photos: Blob[]) {
  const images: PageImage[] = [];
  for (const photo of photos) {
    const { source, quad } = await prepare(photo);
    images.push(await pageImage(source, defaultEdits(quad)));
  }
  return images.length ? buildPdf(images, "a4", "Added pages") : null;
}

/** The pages of the scan in progress, as they were adjusted, as a PDF. */
export async function pdfFromDraft(pages: { source: Blob; edits: Edits }[]) {
  const images: PageImage[] = [];
  for (const page of pages) images.push(await pageImage(page.source, page.edits));
  return buildPdf(images, "a4", "Added pages");
}
