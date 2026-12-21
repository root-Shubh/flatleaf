import { openPdf, removePdf, sharePdf, type SavedPdf } from "../device/documents";
import { Logo, Mascot } from "./Art";
import { fileSize } from "./format";
import { Icon } from "./Icon";

interface Props {
  files: SavedPdf[];
  draft: number;
  onScan(): void;
  onImport(): void;
  onResume(): void;
  onChanged(): void;
  onError(error: unknown): void;
}

const STEPS = [
  ["camera", "Snap", "Photograph the page"],
  ["expand", "Tidy", "Edges and shadows fixed"],
  ["pdf", "Save", "A PDF on your phone"],
] as const;

export function Home({ files, draft, onScan, onImport, onResume, onChanged, onError }: Props) {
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
        <span className="pill">100% offline</span>
      </header>
      <div className="scroll">
        <div className="hero">
          <div>
            <h2>Scan it. Done!</h2>
            <p>Crisp PDFs in seconds. Nothing ever leaves your phone.</p>
          </div>
          <Mascot />
        </div>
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
          <>
            <ol className="steps">
              {STEPS.map(([icon, title, text]) => (
                <li key={title}>
                  <span className="tile">
                    <Icon name={icon} />
                  </span>
                  <strong>{title}</strong>
                  <small>{text}</small>
                </li>
              ))}
            </ol>
            <p className="tip">Tip: a darker table and good light give the best results.</p>
          </>
        ) : (
          <section aria-label="Saved PDFs">
            <h3>Your PDFs</h3>
            <ul className="files">
              {files.map((file) => (
                <li key={file.uri}>
                  <button className="name" onClick={() => run(openPdf(file))}>
                    <span className="tile">
                      <Icon name="pdf" />
                    </span>
                    <span>
                      <strong>{file.name.replace(/\.pdf$/i, "")}</strong>
                      <small>
                        {new Date(file.modified).toLocaleDateString()} · {fileSize(file.size)}
                      </small>
                    </span>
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
