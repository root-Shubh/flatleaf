import { useEffect, useState } from "react";
import { render } from "../imaging/browser";
import { FULL_QUAD, type Edits, type FilterName } from "../imaging/types";
import type { DraftPage } from "../store/draft";
import { Crop } from "./Crop";
import { Icon } from "./Icon";
import { useObjectUrl } from "./useObjectUrl";

const FILTERS: [FilterName, string][] = [
  ["auto", "Enhance"],
  ["original", "Original"],
  ["gray", "Grey"],
  ["bw", "B&W"],
];

interface Props {
  page: DraftPage;
  multiple: boolean;
  onBack(): void;
  onDone(edits: Edits, applyToAll: boolean): void;
  onDelete(): void;
  onError(error: unknown): void;
}

export function Editor({ page, multiple, onBack, onDone, onDelete, onError }: Props) {
  const [edits, setEdits] = useState(page.edits);
  const [tab, setTab] = useState<"crop" | "filter">("crop");
  const [all, setAll] = useState(false);
  const [preview, setPreview] = useState(page.preview);
  const photo = useObjectUrl(page.source);
  const result = useObjectUrl(preview);
  const change = (patch: Partial<Edits>) => setEdits((e) => ({ ...e, ...patch }));
  const turn = () => change({ turns: (edits.turns + 1) % 4 });

  useEffect(() => {
    if (tab !== "filter") return;
    let live = true;
    const timer = setTimeout(() => {
      render(page.source, edits, 900).then((r) => live && setPreview(r.blob), onError);
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [tab, edits, page.source, onError]);

  const remove = () => {
    if (window.confirm("Delete this page?")) onDelete();
  };

  return (
    <main className="editor">
      <header>
        <button className="round" onClick={onBack} aria-label="Cancel">
          <Icon name="back" />
        </button>
        <nav className="segmented">
          <button aria-pressed={tab === "crop"} onClick={() => setTab("crop")}>
            Crop
          </button>
          <button aria-pressed={tab === "filter"} onClick={() => setTab("filter")}>
            Filter
          </button>
        </nav>
        <button className="primary" onClick={() => onDone(edits, all)}>
          <Icon name="check" /> Done
        </button>
      </header>
      <div className="stage">
        {tab === "crop" ? (
          <Crop url={photo} quad={edits.quad} onChange={(quad) => change({ quad })} />
        ) : (
          <img className="result" src={result} alt="Result" />
        )}
      </div>
      {tab === "crop" ? (
        <footer className="tools">
          <button onClick={() => change({ quad: FULL_QUAD })}>
            <Icon name="expand" /> Whole photo
          </button>
          <button onClick={() => change({ quad: page.edits.quad })}>
            <Icon name="undo" /> Undo crop
          </button>
          <button onClick={remove}>
            <Icon name="trash" /> Delete page
          </button>
        </footer>
      ) : (
        <footer className="stack">
          <div className="row filters">
            {FILTERS.map(([value, label]) => (
              <button
                key={value}
                aria-pressed={edits.filter === value}
                onClick={() => change({ filter: value })}
              >
                <span className={`swatch ${value}`} aria-hidden="true" />
                {label}
              </button>
            ))}
            <button onClick={turn}>
              <span className="swatch turn" aria-hidden="true">
                <Icon name="rotate" />
              </span>
              Rotate
            </button>
          </div>
          {(["brightness", "contrast"] as const).map((key) => (
            <label key={key}>
              <span>{key === "brightness" ? "Brightness" : "Contrast"}</span>
              <input
                type="range"
                min={-60}
                max={60}
                value={edits[key]}
                onChange={(e) => change({ [key]: Number(e.target.value) })}
              />
            </label>
          ))}
          {multiple && (
            <label>
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
              <span>Use this filter on all pages</span>
            </label>
          )}
        </footer>
      )}
    </main>
  );
}
