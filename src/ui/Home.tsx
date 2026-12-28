import { openPdf, removePdf, sharePdf, type SavedPdf } from "../device/documents";
import { Logo } from "./Art";
import { fileSize } from "./format";
import { Icon } from "./Icon";

interface Props {
  files: SavedPdf[];
  draft: number;
  onScan(): void;
  onImport(): void;
  onResume(): void;
  onEdit(file: SavedPdf): void;
  onOpenFile(file: File): void;
  onChanged(): void;
  onError(error: unknown): void;
}

export function Home({
  files,
  draft,
  onScan,
  onImport,
  onResume,
  onEdit,
  onOpenFile,
  onChanged,
  onError,
}: Props) {
  const run = (action: Promise<void>) => void action.catch(onError);
  const remove = (file: SavedPdf) => {
    if (window.confirm(`Delete ${file.name} from this device?`)) {
      run(removePdf(file).then(onChanged));
    }
  };
  return (
    <main className="home">
      <header>
        <Logo />
        <h1>Flatleaf</h1>
        <span className="pill">Offline</span>
      </header>
      <div className="scroll">
        {draft > 0 && (
          <button
            className="resume"
            onClick={onResume}
            aria-label={`Continue your scan (${draft} ${draft === 1 ? "page" : "pages"})`}
          >
            <span>
              <strong>Continue your scan</strong>
              <small>
                {draft} {draft === 1 ? "page" : "pages"} waiting
              </small>
            </span>
            <Icon name="right" />
          </button>
        )}
        {files.length === 0 ? (
          <div className="empty">
            <p>No documents yet.</p>
            <p>Scan a page or import photos.</p>
          </div>
        ) : (
          <section aria-label="Saved PDFs">
            <h3>Documents · {files.length}</h3>
            <ul className="files">
              {files.map((file) => (
                <li key={file.uri}>
                  <button className="name" onClick={() => run(openPdf(file))}>
                    <Icon name="pdf" />
                    <span>
                      <strong>{file.name.replace(/\.pdf$/i, "")}</strong>
                      <small>
                        {new Date(file.modified).toLocaleDateString()} · {fileSize(file.size)}
                      </small>
                    </span>
                  </button>
                  <button
                    className="round"
                    onClick={() => onEdit(file)}
                    aria-label={`Edit ${file.name}`}
                  >
                    <Icon name="edit" />
                  </button>
                  <button
                    className="round"
                    onClick={() => run(sharePdf(file))}
                    aria-label={`Share ${file.name}`}
                  >
                    <Icon name="share" />
                  </button>
                  <button
                    className="round"
                    onClick={() => remove(file)}
                    aria-label={`Delete ${file.name}`}
                  >
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <footer>
        <label className="open">
          <Icon name="edit" /> Edit a PDF
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onOpenFile(file);
              e.target.value = "";
            }}
          />
        </label>
        <button onClick={onImport} aria-label="Import photos">
          <Icon name="image" /> Import
        </button>
        <button className="primary grow" onClick={onScan}>
          <Icon name="camera" /> Scan
        </button>
      </footer>
    </main>
  );
}
