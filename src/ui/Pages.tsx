import type { DraftPage } from "../store/draft";
import { Icon } from "./Icon";
import { useObjectUrl } from "./useObjectUrl";

interface Props {
  pages: DraftPage[];
  onBack(): void;
  onEdit(id: string): void;
  onMove(id: string, step: -1 | 1): void;
  onCamera(): void;
  onImport(): void;
  onCreate(): void;
  onDiscard(): void;
}

function Thumb({ blob, label }: { blob: Blob; label: string }) {
  return <img src={useObjectUrl(blob)} alt={label} />;
}

export function Pages(props: Props) {
  const { pages } = props;
  const discard = () => {
    if (window.confirm("Discard this scan and all its pages?")) props.onDiscard();
  };
  return (
    <main>
      <header>
        <button className="round" onClick={props.onBack} aria-label="Back">
          <Icon name="back" />
        </button>
        <h1>
          {pages.length} {pages.length === 1 ? "page" : "pages"}
        </h1>
        <button className="round danger" onClick={discard} aria-label="Discard scan">
          <Icon name="trash" />
        </button>
      </header>
      <ol className="scroll grid">
        {pages.map((page, i) => (
          <li key={page.id}>
            <button className="thumb" onClick={() => props.onEdit(page.id)}>
              <Thumb blob={page.preview} label={`Edit page ${i + 1}`} />
            </button>
            <div className="row">
              <button
                className="round"
                disabled={i === 0}
                onClick={() => props.onMove(page.id, -1)}
                aria-label={`Move page ${i + 1} earlier`}
              >
                <Icon name="left" />
              </button>
              <span className="number">{i + 1}</span>
              <button
                className="round"
                disabled={i === pages.length - 1}
                onClick={() => props.onMove(page.id, 1)}
                aria-label={`Move page ${i + 1} later`}
              >
                <Icon name="right" />
              </button>
            </div>
          </li>
        ))}
        <li>
          <button className="add" onClick={props.onCamera}>
            <Icon name="plus" /> Add page
          </button>
        </li>
      </ol>
      <footer>
        <button onClick={props.onImport}>
          <Icon name="image" /> Import
        </button>
        <button className="primary grow" disabled={pages.length === 0} onClick={props.onCreate}>
          <Icon name="pdf" /> Create PDF
        </button>
      </footer>
    </main>
  );
}
