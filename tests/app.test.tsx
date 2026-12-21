import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { toBase64 } from "../src/device/documents";
import { defaultEdits } from "../src/imaging/types";
import { clearDraft, loadDraft, move, savePage, type DraftPage } from "../src/store/draft";
import { defaultName, fileSize } from "../src/ui/format";

const page = (id: string, order: number): DraftPage => ({
  id,
  order,
  source: new Blob(["s"]),
  preview: new Blob(["p"]),
  edits: defaultEdits(),
});

beforeEach(async () => {
  URL.createObjectURL = vi.fn(() => "blob:page");
  URL.revokeObjectURL = vi.fn();
  await clearDraft();
});
afterEach(cleanup);

describe("app", () => {
  it("starts with scan and import", () => {
    render(<App />);
    expect(screen.getByRole("button", { name: "Scan" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import photos" })).toBeInTheDocument();
  });

  it("offers to continue a saved scan and shows its pages in order", async () => {
    await savePage(page("b", 1));
    await savePage(page("a", 0));
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue your scan (2 pages)" }));
    expect(screen.getAllByRole("img").map((i) => i.getAttribute("alt"))).toEqual([
      "Edit page 1",
      "Edit page 2",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Create PDF" }));
    expect(screen.getByRole("button", { name: "Save PDF" })).toBeInTheDocument();
  });
});

describe("draft", () => {
  it("keeps pages across loads and reorders them", async () => {
    await savePage(page("a", 0));
    await savePage(page("b", 1));
    const pages = await loadDraft();
    expect(move(pages, "b", -1).map((p) => [p.id, p.order])).toEqual([
      ["b", 0],
      ["a", 1],
    ]);
    expect(move(pages, "a", -1)).toBe(pages);
  });
});

describe("helpers", () => {
  it("names, sizes and encodes", () => {
    expect(defaultName(new Date(2026, 0, 5, 9, 7))).toBe("Scan 2026-01-05 0907");
    expect(fileSize(2048)).toBe("2 KB");
    expect(fileSize(3 * 1024 * 1024)).toBe("3.0 MB");
    const bytes = new Uint8Array(100000).map((_, i) => i % 251);
    expect(Buffer.from(toBase64(bytes), "base64")).toEqual(Buffer.from(bytes));
  });
});
