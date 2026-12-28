import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = worker;

export interface PageView {
  url: string;
  width: number;
  height: number;
}

const documents = new WeakMap<Uint8Array, Promise<PDFDocumentProxy>>();

/** Draws one page of a PDF to an image, \`width\` pixels wide. */
export async function viewPage(
  bytes: Uint8Array,
  index: number,
  turns: number,
  width: number,
): Promise<PageView> {
  let opened = documents.get(bytes);
  if (!opened) {
    // The reader takes over the buffer it is given, so it gets a copy.
    opened = getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    documents.set(bytes, opened);
  }
  const page = await (await opened).getPage(index + 1);
  const rotation = (page.rotate + turns * 90) % 360;
  const scale = width / page.getViewport({ scale: 1, rotation }).width;
  const viewport = page.getViewport({ scale, rotation });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
  return { url: canvas.toDataURL("image/jpeg", 0.85), width: canvas.width, height: canvas.height };
}
