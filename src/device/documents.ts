import { Capacitor, registerPlugin } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";

export interface SavedPdf {
  uri: string;
  name: string;
  size: number;
  /** Milliseconds since 1970. */
  modified: number;
}

interface DocumentsPlugin {
  saveToDownloads(options: { path: string; name: string }): Promise<SavedPdf>;
  list(): Promise<{ files: SavedPdf[] }>;
  read(options: { uri: string }): Promise<{ path: string }>;
  open(options: { uri: string }): Promise<void>;
  share(options: { uri: string; name: string }): Promise<void>;
  remove(options: { uri: string }): Promise<void>;
}

const native = registerPlugin<DocumentsPlugin>("Documents");

/** Divisible by three, so each chunk encodes to base64 without padding in the middle. */
const CHUNK = 3 * 256 * 1024;

export function toBase64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

function download(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Saves to Downloads/Flatleaf. Returns null in a browser, where the file is just downloaded. */
export async function savePdf(
  bytes: Uint8Array<ArrayBuffer>,
  name: string,
): Promise<SavedPdf | null> {
  if (!Capacitor.isNativePlatform()) {
    download(bytes, name);
    return null;
  }
  const temp = { path: "export.pdf", directory: Directory.Cache };
  try {
    await Filesystem.writeFile({ ...temp, data: toBase64(bytes.subarray(0, CHUNK)) });
    for (let at = CHUNK; at < bytes.length; at += CHUNK) {
      await Filesystem.appendFile({ ...temp, data: toBase64(bytes.subarray(at, at + CHUNK)) });
    }
    const { uri } = await Filesystem.getUri(temp);
    return await native.saveToDownloads({ path: uri, name });
  } finally {
    await Filesystem.deleteFile(temp).catch(() => {});
  }
}

export async function listPdfs(): Promise<SavedPdf[]> {
  if (!Capacitor.isNativePlatform()) return [];
  return (await native.list()).files;
}

/** The contents of a saved PDF, so that it can be edited. */
export async function readPdf(file: SavedPdf): Promise<Uint8Array> {
  const { path } = await native.read({ uri: file.uri });
  const response = await fetch(Capacitor.convertFileSrc(path));
  if (!response.ok) throw new Error("The file could not be read.");
  return new Uint8Array(await response.arrayBuffer());
}

export const openPdf = (file: SavedPdf) => native.open({ uri: file.uri });
export const sharePdf = (file: SavedPdf) => native.share({ uri: file.uri, name: file.name });
export const removePdf = (file: SavedPdf) => native.remove({ uri: file.uri });
