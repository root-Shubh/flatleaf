import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { isCancel, onRestoredPhotos, pickPhotos, takePhoto } from "./device/camera";
import { listPdfs, readPdf, type SavedPdf } from "./device/documents";
import { prepare, render } from "./imaging/browser";
import { defaultEdits, type Edits } from "./imaging/types";
import { pdfFromDraft, pdfFromPhotos } from "./pdf/fromPhotos";
import { clearDraft, loadDraft, move, removePage, savePage, type DraftPage } from "./store/draft";
import { Editor } from "./ui/Editor";
import { Export } from "./ui/Export";
import { Home } from "./ui/Home";
import { Pages } from "./ui/Pages";

type Screen =
  | { name: "home" }
  | { name: "pages" }
  | { name: "edit"; id: string }
  | { name: "export" }
  | { name: "pdf"; title: string; bytes: Uint8Array };

// The PDF libraries are large, so they are loaded the first time a PDF is edited.
const PdfEditor = lazy(() => import("./ui/PdfEditor").then((m) => ({ default: m.PdfEditor })));

const ignoreCancel = (problem: unknown) => {
  if (isCancel(problem)) return null;
  throw problem;
};

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [pages, setPages] = useState<DraftPage[]>([]);
  const [files, setFiles] = useState<SavedPdf[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const current = useRef<DraftPage[]>([]);
  const unsaved = useRef(false);

  const update = useCallback((next: DraftPage[]) => {
    current.current = next;
    setPages(next);
  }, []);

  const fail = useCallback((problem: unknown) => {
    if (!isCancel(problem)) setError((problem as Error)?.message || "Something went wrong.");
  }, []);

  const refresh = useCallback(() => {
    listPdfs().then(setFiles, fail);
  }, [fail]);

  const add = useCallback(
    async (photos: Blob[]) => {
      const added: string[] = [];
      try {
        for (const [index, photo] of photos.entries()) {
          setBusy(`Processing photo ${index + 1} of ${photos.length}…`);
          const { source, quad } = await prepare(photo);
          const edits = defaultEdits(quad);
          const { blob } = await render(source, edits, 900);
          const order = (current.current.at(-1)?.order ?? -1) + 1;
          const page = { id: crypto.randomUUID(), order, source, preview: blob, edits };
          await savePage(page);
          update([...current.current, page]);
          added.push(page.id);
        }
      } catch (problem) {
        fail(problem);
      }
      setBusy("");
      // A single photo opens straight in the editor, to check the corners.
      const [first] = added;
      if (first) setScreen(added.length === 1 ? { name: "edit", id: first } : { name: "pages" });
    },
    [fail, update],
  );

  const capture = async (from: () => Promise<Blob[]>) => {
    setError("");
    try {
      await add(await from());
    } catch (problem) {
      fail(problem);
    }
  };

  useEffect(() => {
    const ready = loadDraft().then(update, fail);
    refresh();
    // Photos restored after a restart wait until the saved pages are loaded.
    return onRestoredPhotos((photos) => void ready.then(() => add(photos)));
  }, [add, fail, refresh, update]);

  const back = useCallback(() => {
    setError("");
    if (screen.name === "home") return false;
    if (screen.name === "pdf") {
      if (unsaved.current && !window.confirm("Leave without saving your changes?")) return true;
      unsaved.current = false;
      setScreen({ name: "home" });
      refresh();
      return true;
    }
    setScreen((s): Screen => (s.name === "pages" ? { name: "home" } : { name: "pages" }));
    if (screen.name === "pages") refresh();
    return true;
  }, [screen, refresh]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = NativeApp.addListener("backButton", () => {
      if (!back()) void NativeApp.exitApp();
    });
    return () => void listener.then((l) => l.remove());
  }, [back]);

  const saveEdits = async (page: DraftPage, edits: Edits, all: boolean) => {
    setError("");
    try {
      const targets = all ? current.current : [page];
      for (const [index, target] of targets.entries()) {
        setBusy(`Applying ${index + 1} of ${targets.length}…`);
        const own =
          target.id === page.id
            ? edits
            : {
                ...target.edits,
                filter: edits.filter,
                brightness: edits.brightness,
                contrast: edits.contrast,
              };
        const { blob } = await render(target.source, own, 900);
        const next = { ...target, edits: own, preview: blob };
        await savePage(next);
        update(current.current.map((p) => (p.id === next.id ? next : p)));
      }
      setScreen({ name: "pages" });
    } catch (problem) {
      fail(problem);
    }
    setBusy("");
  };

  const remove = async (id: string) => {
    try {
      await removePage(id);
      update(current.current.filter((p) => p.id !== id));
      setScreen(current.current.length ? { name: "pages" } : { name: "home" });
    } catch (problem) {
      fail(problem);
    }
  };

  const reorder = async (id: string, step: -1 | 1) => {
    const next = move(current.current, id, step);
    update(next);
    try {
      await Promise.all(next.map(savePage));
    } catch (problem) {
      fail(problem);
    }
  };

  const discard = async () => {
    try {
      await clearDraft();
      update([]);
      setScreen({ name: "home" });
      refresh();
    } catch (problem) {
      fail(problem);
    }
  };

  const openEditor = async (title: string, read: () => Promise<Uint8Array>) => {
    setError("");
    setBusy("Opening…");
    try {
      const bytes = await read();
      unsaved.current = false;
      setScreen({ name: "pdf", title, bytes });
    } catch (problem) {
      fail(problem);
    }
    setBusy("");
  };

  const sources = {
    camera: () => takePhoto().then(pdfFromPhotos, ignoreCancel),
    photos: () => pickPhotos().then(pdfFromPhotos, ignoreCancel),
    scan: pages.length ? () => pdfFromDraft(current.current) : undefined,
  };

  const editing = screen.name === "edit" ? pages.find((p) => p.id === screen.id) : undefined;

  return (
    <>
      {error && (
        <p role="alert" className="error" onClick={() => setError("")}>
          {error}
        </p>
      )}
      {screen.name === "pdf" ? (
        <Suspense
          fallback={
            <div className="busy" role="status">
              Opening…
            </div>
          }
        >
          <PdfEditor
            name={screen.title}
            bytes={screen.bytes}
            sources={sources}
            onBack={back}
            onDirty={(dirty) => (unsaved.current = dirty)}
            onError={fail}
          />
        </Suspense>
      ) : screen.name === "pages" ? (
        <Pages
          pages={pages}
          onBack={back}
          onEdit={(id) => setScreen({ name: "edit", id })}
          onMove={reorder}
          onCamera={() => capture(takePhoto)}
          onImport={() => capture(pickPhotos)}
          onCreate={() => setScreen({ name: "export" })}
          onDiscard={discard}
        />
      ) : editing ? (
        <Editor
          key={editing.id}
          page={editing}
          multiple={pages.length > 1}
          onBack={back}
          onDone={(edits, all) => saveEdits(editing, edits, all)}
          onDelete={() => remove(editing.id)}
          onError={fail}
        />
      ) : screen.name === "export" ? (
        <Export pages={pages} onBack={back} onFinish={discard} onError={fail} />
      ) : (
        <Home
          files={files}
          draft={pages.length}
          onScan={() => capture(takePhoto)}
          onImport={() => capture(pickPhotos)}
          onResume={() => setScreen({ name: "pages" })}
          onEdit={(file) => openEditor(file.name, () => readPdf(file))}
          onOpenFile={(file) =>
            openEditor(file.name, async () => new Uint8Array(await file.arrayBuffer()))
          }
          onChanged={refresh}
          onError={fail}
        />
      )}
      {busy && (
        <div className="busy" role="status">
          {busy}
        </div>
      )}
    </>
  );
}
