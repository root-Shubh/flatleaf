// @vitest-environment node
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { buildPdf, layout, pdfFileName, type PageImage } from "./pdf";

const page = (width: number, height: number): PageImage => ({
  jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
  width,
  height,
});

describe("PDF writer", () => {
  it("writes a file that a PDF reader opens, with every page and the title", async () => {
    const bytes = buildPdf([page(1000, 1400), page(1400, 1000)], "a4", "Résumé 1");
    const pdf = await getDocument({ data: bytes }).promise;
    expect(pdf.numPages).toBe(2);
    expect((await pdf.getPage(1)).view).toEqual([0, 0, 595.28, 841.89]);
    expect((await pdf.getPage(2)).view).toEqual([0, 0, 841.89, 595.28]);
    expect((await pdf.getMetadata()).info).toMatchObject({ Title: "Résumé 1" });
  });

  it("has a cross-reference table that points at each object", () => {
    const text = new TextDecoder("latin1").decode(buildPdf([page(10, 10)], "fit", "x"));
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(6);
    offsets.forEach((offset, i) => {
      expect(text.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true);
    });
  });

  it("refuses to write an empty document", () => {
    expect(() => buildPdf([], "a4", "x")).toThrow();
  });

  it("fits the whole image on the page without cropping", () => {
    const box = layout(1000, 3000, "letter");
    expect(box.height).toBeCloseTo(792);
    expect(box.width).toBeLessThan(612);
    expect(box.x).toBeGreaterThan(0);
  });

  it("makes safe file names", () => {
    expect(pdfFileName("  ../Tax: 2026?.pdf ")).toBe("Tax 2026.pdf");
    expect(pdfFileName("///")).toBe("Scan.pdf");
  });
});
