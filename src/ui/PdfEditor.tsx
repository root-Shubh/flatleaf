import { useEffect, useRef, useState, type PointerEvent } from "react";
import { openPdf, savePdf, sharePdf, type SavedPdf } from "../device/documents";
import { buildEdited, openForEdit, turnMarks, type EditPage, type Mark } from "../pdf/edit";
import { pdfFileName } from "../pdf/pdf";
import { textImage } from "../pdf/textImage";
import { viewPage, type PageView } from "../pdf/view";
import { fileSize } from "./format";
import { Icon } from "./Icon";
import { SignPad } from "./SignPad";

/** Where new pages can come from. Each returns a PDF, or nothing when the person backs out. */
export interface PageSources {
  camera(): Promise<Uint8Array | null>;
  photos(): Promise<Uint8Array | null>;
  /** Present while a scan is in progress. */
  scan?: () => Promise<Uint8Array | null>;
}

interface Props {
  name: string;
  bytes: Uint8Array;
  sources: PageSources;
  onBack(): void;
  onDirty(dirty: boolean): void;
  onError(error: unknown): void;
}

const INKS = ["#111111", "#10205c", "#c62828", "#1b7f3b"];

type Sheet = "text" | "sign" | "add" | "save" | null;

const pagesOf = async (bytes: Uint8Array, doc: number): Promise<EditPage[]> =>
  Array.from({ length: (await openForEdit(bytes)).getPageCount() }, (_, index) => ({
    id: crypto.randomUUID(),
    doc,
    index,
    turns: 0,
    marks: [],
  }));

export function PdfEditor({ name, bytes, sources, onBack, onDirty, onError }: Props) {
  const docs = useRef<Uint8Array[]>([bytes]);
  const [pages, setPages] = useState<EditPage[]>([]);
  const [current, setCurrent] = useState(0);
  const [view, setView] = useState<PageView & { key: string }>();
  const [selected, setSelected] = useState("");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState("Opening…");
  const [draft, setDraft] = useState({ value: "", color: INKS[0]!, bold: false });
  const [fileName, setFileName] = useState(`${name.replace(/\.pdf$/i, "")} (edited)`);
  const [saved, setSaved] = useState<{ file: SavedPdf | null; name: string; bytes: number }>();
  const drag = useRef<{ x: number; y: number; mark: Mark; resize: boolean } | null>(null);

  const page = pages[current];
  const key = page ? `${page.doc}.${page.index}.${page.turns}` : "";
  const shown = view?.key === key ? view : undefined;
  const mark = page?.marks.find((m) => m.id === selected);

  useEffect(() => {
    pagesOf(bytes, 0).then(
      (all) => {
        setPages(all);
        setBusy("");
      },
      (problem) => {
        onError(problem);
        onBack();
      },
    );
    // The document is read once, when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!page) return;
    let live = true;
    viewPage(docs.current[page.doc]!, page.index, page.turns, 1100).then(
      (result) => live && setView({ ...result, key }),
      onError,
    );
    return () => {
      live = false;
    };
    // Only the source page and its turn change what is drawn, not the marks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, onError]);

  const change = (next: EditPage[]) => {
    setPages(next);
    setSaved(undefined);
    onDirty(true);
  };
  const setMarks = (marks: Mark[]) =>
    change(pages.map((p, i) => (i === current ? { ...p, marks } : p)));
  const update = (next: Mark) => setMarks(page!.marks.map((m) => (m.id === next.id ? next : m)));

  const add = (next: Omit<Mark, "id" | "x" | "y">) => {
    const id = crypto.randomUUID();
    // Each new item sits a little lower than the last, so none hides another.
    const x = (1 - next.w) / 2;
    const y = Math.min(0.9, (1 - next.h) / 2 + (page!.marks.length % 6) * 0.05);
    setMarks([...page!.marks, { ...next, id, x, y }]);
    setSelected(id);
    setSheet(null);
  };
  /** Adds a picture \`w\` wide, as a share of the page, keeping its shape. */
  const addImage = (png: string, aspect: number, w: number, text?: Mark["text"]) =>
    add({ type: "image", png, text, w, h: (w * shown!.width) / shown!.height / aspect });

  const addText = (value: string, color: string, bold: boolean) => {
    const image = textImage(value, color, bold);
    // A line of text is about 2.2% of the page height.
    const height = 0.022 * image.lines;
    const w = Math.min(0.9, (height * image.aspect * shown!.height) / shown!.width);
    addImage(image.png, image.aspect, w, { value, color, bold });
  };

  const applyText = () => {
    const value = draft.value.trim();
    if (!value) return;
    if (!mark?.text) return addText(value, draft.color, draft.bold);
    const image = textImage(value, draft.color, draft.bold);
    const lineHeight = mark.h / mark.text.value.split("\n").length;
    const h = lineHeight * image.lines;
    const w = (h * image.aspect * shown!.height) / shown!.width;
    update({ ...mark, png: image.png, text: { ...draft, value }, w, h });
    setSheet(null);
  };

  const startText = () => {
    setSelected("");
    setDraft((d) => ({ ...d, value: "" }));
    setSheet("text");
  };

  const down = (event: PointerEvent<HTMLElement>, target: Mark, resize: boolean) => {
    event.stopPropagation();
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setSelected(target.id);
    drag.current = { x: event.clientX, y: event.clientY, mark: target, resize };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const from = drag.current;
    if (!from) return;
    const frame = event.currentTarget.getBoundingClientRect();
    const dx = (event.clientX - from.x) / frame.width;
    const dy = (event.clientY - from.y) / frame.height;
    if (dx === 0 && dy === 0) return;
    const start = from.mark;
    if (!from.resize) {
      const x = Math.min(1 - start.w / 2, Math.max(-start.w / 2, start.x + dx));
      const y = Math.min(1 - start.h / 2, Math.max(-start.h / 2, start.y + dy));
      return update({ ...start, x, y });
    }
    const w = Math.max(0.02, start.w + dx);
    const h = start.type === "image" ? (start.h * w) / start.w : Math.max(0.008, start.h + dy);
    update({ ...start, w, h });
  };

  const rotate = () => {
    const aspect = shown!.width / shown!.height;
    change(
      pages.map((p, i) =>
        i === current ? { ...p, turns: (p.turns + 1) % 4, marks: turnMarks(p.marks, aspect) } : p,
      ),
    );
  };
  const shift = (step: -1 | 1) => {
    const next = [...pages];
    [next[current], next[current + step]] = [next[current + step]!, next[current]!];
    change(next);
    setCurrent(current + step);
  };
  const removePage = () => {
    if (!window.confirm("Delete this page from the new copy?")) return;
    change(pages.filter((_, i) => i !== current));
    setCurrent(Math.max(0, current - 1));
  };

  const addPages = async (from: () => Promise<Uint8Array | null>) => {
    setSheet(null);
    try {
      const added = await from();
      if (!added) return;
      setBusy("Adding pages…");
      const more = await pagesOf(added, docs.current.length);
      docs.current.push(added);
      change([...pages, ...more]);
      setCurrent(pages.length);
    } catch (problem) {
      onError(problem);
    }
    setBusy("");
  };

  const save = async () => {
    setSheet(null);
    setBusy("Saving…");
    try {
      const target = pdfFileName(fileName);
      const out = await buildEdited(docs.current, pages, target.replace(/\.pdf$/, ""));
      const file = await savePdf(out, target);
      setSaved({ file, name: file?.name ?? target, bytes: out.length });
      onDirty(false);
    } catch (problem) {
      onError(problem);
    }
    setBusy("");
  };

  if (saved) {
    const run = (action: Promise<void>) => void action.catch(onError);
    const file = saved.file;
    return (
      <main className="done">
        <div className="check">
          <Icon name="check" />
        </div>
        <h1>PDF saved</h1>
        <p>
          <strong>{saved.name}</strong>
          <br />
          <small>
            {fileSize(saved.bytes)} · {file ? "Downloads/Flatleaf" : "Your downloads"}
          </small>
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
        <button className="primary" onClick={onBack}>
          Done
        </button>
        <button className="link" onClick={() => setSaved(undefined)}>
          Keep editing
        </button>
      </main>
    );
  }

  const tools = mark
    ? ([
        ["trash", "Remove", () => setMarks(page!.marks.filter((m) => m !== mark))],
        ...(mark.text
          ? ([
              [
                "text",
                "Edit text",
                () => {
                  setDraft(mark.text!);
                  setSheet("text");
                },
              ],
            ] as const)
          : []),
        ["check", "Done", () => setSelected("")],
      ] as const)
    : ([
        ["text", "Text", startText],
        ["pen", "Sign", () => setSheet("sign")],
        ["calendar", "Date", () => addText(new Date().toLocaleDateString(), INKS[0]!, false)],
        ["check", "Tick", () => addText("✓", INKS[0]!, true)],
        ["marker", "Highlight", () => add({ type: "highlight", w: 0.4, h: 0.025 })],
        ["eraser", "White-out", () => add({ type: "cover", w: 0.3, h: 0.04 })],
      ] as const);

  return (
    <main className="pdf">
      <header>
        <button className="round bare" onClick={onBack} aria-label="Back">
          <Icon name="back" />
        </button>
        <h1>
          Edit PDF{" "}
          <small>
            {pages.length ? current + 1 : 0}/{pages.length}
          </small>
        </h1>
        <button className="round" onClick={rotate} disabled={!shown} aria-label="Rotate page">
          <Icon name="rotate" />
        </button>
        <button
          className="round"
          onClick={removePage}
          disabled={pages.length < 2}
          aria-label="Delete page"
        >
          <Icon name="trash" />
        </button>
        <button className="primary" onClick={() => setSheet("save")} disabled={!page}>
          Save
        </button>
      </header>
      <div className="sheet-area" onPointerDown={() => setSelected("")}>
        {shown && (
          <div
            className="paper"
            style={{
              width: `min(100cqw, 100cqh * ${shown.width / shown.height})`,
              aspectRatio: `${shown.width} / ${shown.height}`,
            }}
            onPointerMove={move}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <img src={shown.url} alt={`Page ${current + 1}`} draggable={false} />
            {page!.marks.map((m) => (
              <div
                key={m.id}
                className={`mark ${m.type}${m.id === selected ? " selected" : ""}`}
                style={{
                  left: `${m.x * 100}%`,
                  top: `${m.y * 100}%`,
                  width: `${m.w * 100}%`,
                  height: `${m.h * 100}%`,
                }}
                onPointerDown={(event) => down(event, m, false)}
              >
                {m.png && <img src={m.png} alt={m.text?.value ?? "Signature"} draggable={false} />}
                {m.id === selected && (
                  <button
                    className="grip"
                    aria-label="Resize"
                    onPointerDown={(event) => down(event, m, true)}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <nav className="strip" aria-label="Pages">
        <button onClick={() => shift(-1)} disabled={current === 0} aria-label="Move page earlier">
          <Icon name="left" />
        </button>
        {pages.map((p, i) => (
          <button
            key={p.id}
            aria-pressed={i === current}
            aria-label={`Show page ${i + 1}`}
            onClick={() => {
              setCurrent(i);
              setSelected("");
            }}
          >
            {i + 1}
          </button>
        ))}
        <button className="add" onClick={() => setSheet("add")} aria-label="Add pages">
          <Icon name="plus" />
        </button>
        <button
          onClick={() => shift(1)}
          disabled={current >= pages.length - 1}
          aria-label="Move page later"
        >
          <Icon name="right" />
        </button>
      </nav>
      <footer className="toolbar">
        {tools.map(([icon, label, action]) => (
          <button key={label} onClick={action} disabled={!shown}>
            <Icon name={icon} />
            {label}
          </button>
        ))}
      </footer>

      {sheet === "text" && (
        <div className="backdrop">
          <div className="panel" role="dialog" aria-label="Text">
            <textarea
              aria-label="Text to add"
              rows={3}
              autoFocus
              value={draft.value}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
            />
            <div className="row inks">
              {INKS.map((color) => (
                <button
                  key={color}
                  aria-label={`Colour ${color}`}
                  aria-pressed={draft.color === color}
                  onClick={() => setDraft({ ...draft, color })}
                >
                  <span className="ink" style={{ background: color }} />
                </button>
              ))}
              <button
                aria-pressed={draft.bold}
                onClick={() => setDraft({ ...draft, bold: !draft.bold })}
              >
                Bold
              </button>
            </div>
            <div className="row">
              <button onClick={() => setSheet(null)}>Cancel</button>
              <button className="primary" disabled={!draft.value.trim()} onClick={applyText}>
                Place
              </button>
            </div>
          </div>
        </div>
      )}
      {sheet === "sign" && (
        <SignPad onCancel={() => setSheet(null)} onDone={(s) => addImage(s.png, s.aspect, 0.3)} />
      )}
      {sheet === "add" && (
        <div className="backdrop">
          <div className="panel" role="dialog" aria-label="Add pages">
            <h3>Add pages</h3>
            <button onClick={() => addPages(sources.camera)}>
              <Icon name="camera" /> From camera
            </button>
            <button onClick={() => addPages(sources.photos)}>
              <Icon name="image" /> From photos
            </button>
            <label className="file">
              <Icon name="pdf" /> From another PDF
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void addPages(async () => new Uint8Array(await file.arrayBuffer()));
                }}
              />
            </label>
            {sources.scan && (
              <button onClick={() => addPages(sources.scan!)}>
                <Icon name="plus" /> From the scan in progress
              </button>
            )}
            <button className="link" onClick={() => setSheet(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {sheet === "save" && (
        <div className="backdrop">
          <div className="panel" role="dialog" aria-label="Save">
            <label className="field">
              <span>Save a copy as</span>
              <input
                value={fileName}
                maxLength={80}
                onChange={(e) => setFileName(e.target.value)}
              />
            </label>
            <p className="meta">
              The original stays as it is. White-out hides content but does not erase it from the
              file.
            </p>
            <div className="row">
              <button onClick={() => setSheet(null)}>Cancel</button>
              <button className="primary" onClick={save}>
                Save copy
              </button>
            </div>
          </div>
        </div>
      )}
      {busy && (
        <div className="busy" role="status">
          {busy}
        </div>
      )}
    </main>
  );
}
