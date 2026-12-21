import { useState } from "react";
import { openPdf, savePdf, sharePdf, type SavedPdf } from "../device/documents";
import { render, SOURCE_SIDE } from "../imaging/browser";
import { buildPdf, pdfFileName, type PageImage, type PageSize } from "../pdf/pdf";
import type { DraftPage } from "../store/draft";
import { Mascot } from "./Art";
import { defaultName, fileSize } from "./format";
import { Icon } from "./Icon";

const SIZES: [PageSize, string][] = [
  ["a4", "A4"],
  ["letter", "Letter"],
  ["fit", "Fit page"],
];

interface Props {
  pages: DraftPage[];
  onBack(): void;
  onFinish(): void;
  onError(error: unknown): void;
}

export function Export({ pages, onBack, onFinish, onError }: Props) {
  const [name, setName] = useState(defaultName);
  const [size, setSize] = useState<PageSize>("a4");
  const [small, setSmall] = useState(false);
  const [progress, setProgress] = useState("");
  const [saved, setSaved] = useState<{ file: SavedPdf | null; name: string; bytes: number }>();

  const create = async () => {
    try {
      const images: PageImage[] = [];
      for (const [i, page] of pages.entries()) {
        setProgress(`Page ${i + 1} of ${pages.length}…`);
        const out = await render(page.source, page.edits, small ? 1800 : SOURCE_SIDE);
        images.push({
          jpeg: new Uint8Array(await out.blob.arrayBuffer()),
          width: out.width,
          height: out.height,
        });
      }
      setProgress("Saving…");
      const fileName = pdfFileName(name);
      const bytes = buildPdf(images, size, fileName.replace(/\.pdf$/, ""));
      const file = await savePdf(bytes, fileName);
      setSaved({ file, name: file?.name ?? fileName, bytes: bytes.length });
    } catch (problem) {
      onError(problem);
    }
    setProgress("");
  };

  if (saved) {
    const run = (action: Promise<void>) => void action.catch(onError);
    const file = saved.file;
    return (
      <main className="done">
        <div className="celebrate">
          <Mascot />
        </div>
        <h1>PDF saved!</h1>
        <p>
          <strong>{saved.name}</strong>
          <br />
          {fileSize(saved.bytes)} · {file ? "Downloads/Flatleaf" : "Your downloads"}
        </p>
        {file && (
          <div className="row">
            <button onClick={() => run(openPdf(file))}>
              <Icon name="pdf" /> Open
            </button>
            <button onClick={() => run(sharePdf(file))}>
              <Icon name="share" /> Share
            </button>
          </div>
        )}
        <button className="primary" onClick={onFinish}>
          <Icon name="check" /> Done
        </button>
        <button className="link" onClick={() => setSaved(undefined)}>
          Change and save again
        </button>
      </main>
    );
  }

  return (
    <main>
      <header>
        <button className="round" onClick={onBack} disabled={progress !== ""} aria-label="Back">
          <Icon name="back" />
        </button>
        <h1>Create PDF</h1>
      </header>
      <div className="scroll form">
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </label>
        <div className="field">
          <span>Page size</span>
          <div className="segmented" role="group" aria-label="Page size">
            {SIZES.map(([value, label]) => (
              <button key={value} aria-pressed={size === value} onClick={() => setSize(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <label>
          <input type="checkbox" checked={small} onChange={(e) => setSmall(e.target.checked)} />
          <span>Smaller file (less detail)</span>
        </label>
      </div>
      <footer>
        <button className="primary grow" disabled={progress !== ""} onClick={create}>
          {progress || "Save PDF"}
        </button>
      </footer>
    </main>
  );
}
