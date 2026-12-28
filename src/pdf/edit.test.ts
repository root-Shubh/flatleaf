// @vitest-environment node
import { PDFDocument, degrees } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildEdited, openForEdit, place, turnMarks, type EditPage, type Mark } from "./edit";

const sheet = async (count: number, rotation = 0) => {
  const doc = await PDFDocument.create();
  for (let i = 0; i < count; i++) doc.addPage([200, 300]).setRotation(degrees(rotation));
  return doc.save();
};
const page = (doc: number, index: number, turns = 0, marks: Mark[] = []): EditPage => ({
  id: `${doc}.${index}`,
  doc,
  index,
  turns,
  marks,
});

describe("placing on a page", () => {
  const box = { x: 0, y: 0, width: 200, height: 300 };
  const corner = { x: 0, y: 0, w: 0.1, h: 0.1 };

  it("puts the shown top left where the viewer will show it, at every angle", () => {
    expect(place(box, 0, corner)).toEqual({ x: 0, y: 270, width: 20, height: 30, rotate: 0 });
    // Turned pages are 300 wide and 200 high on screen.
    expect(place(box, 90, corner)).toEqual({ x: 20, y: 0, width: 30, height: 20, rotate: 90 });
    expect(place(box, 180, corner)).toEqual({ x: 200, y: 30, width: 20, height: 30, rotate: 180 });
    expect(place(box, 270, corner)).toEqual({ x: 180, y: 300, width: 30, height: 20, rotate: 270 });
  });

  it("turns areas with the page and keeps pictures upright", () => {
    const at = { id: "m", x: 0.1, y: 0.2, w: 0.3, h: 0.1 };
    const [area] = turnMarks([{ ...at, type: "cover" }], 2 / 3);
    expect([area!.x, area!.y, area!.w, area!.h].map((v) => +v.toFixed(3))).toEqual([
      0.7, 0.1, 0.1, 0.3,
    ]);
    const [picture] = turnMarks([{ ...at, type: "image" }], 2 / 3);
    expect(picture!.w).toBeCloseTo(0.2);
    expect(picture!.h).toBeCloseTo(0.15);
  });
});

describe("building the edited copy", () => {
  it("joins documents in the chosen order and turns pages", async () => {
    const first = await sheet(2);
    const second = await sheet(1, 90);
    const marks: Mark[] = [{ id: "h", type: "highlight", x: 0.1, y: 0.1, w: 0.5, h: 0.1 }];
    const out = await buildEdited([first, second], [page(1, 0, 1), page(0, 1, 0, marks)], "Joined");
    const result = await PDFDocument.load(out);
    expect(result.getPageCount()).toBe(2);
    expect(result.getPages().map((p) => p.getRotation().angle)).toEqual([180, 0]);
    expect(result.getTitle()).toBe("Joined");
  });

  it("refuses an empty result and explains a broken file", async () => {
    await expect(buildEdited([], [], "x")).rejects.toThrow("at least one page");
    await expect(openForEdit(new Uint8Array([1, 2, 3]))).rejects.toThrow("could not be read");
  });
});
