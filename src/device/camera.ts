import { App } from "@capacitor/app";
import { Camera, CameraDirection, MediaTypeSelection, type MediaResult } from "@capacitor/camera";
import { Capacitor } from "@capacitor/core";

const read = async (result: MediaResult): Promise<Blob> => {
  const path = result.webPath ?? (result.uri && Capacitor.convertFileSrc(result.uri));
  if (!path) throw new Error("The photo could not be read.");
  return (await fetch(path)).blob();
};

/** Cancelling the camera or the gallery is not an error. */
export const isCancel = (error: unknown) =>
  /cancel/i.test(String((error as Error)?.message ?? error));

/** Opens the system camera, which gives the sensor's full quality and needs no permission. */
export async function takePhoto(): Promise<Blob[]> {
  const result = await Camera.takePhoto({
    quality: 100,
    correctOrientation: true,
    saveToGallery: false,
    editable: "no",
    cameraDirection: CameraDirection.Rear,
    webUseInput: true,
  });
  return [await read(result)];
}

export async function pickPhotos(): Promise<Blob[]> {
  const { results } = await Camera.chooseFromGallery({
    mediaType: MediaTypeSelection.Photo,
    allowMultipleSelection: true,
    limit: 30,
    quality: 100,
    webUseInput: true,
  });
  return Promise.all(results.map(read));
}

/** Android may close the app while the camera is open. This delivers the photo afterwards. */
export function onRestoredPhotos(handle: (photos: Blob[]) => void) {
  const listener = App.addListener("appRestoredResult", (event) => {
    if (event.pluginId !== "Camera" || !event.success) return;
    const data = event.data as MediaResult & { results?: MediaResult[] };
    void Promise.all((data.results ?? [data]).map(read)).then(handle);
  });
  return () => void listener.then((l) => l.remove());
}
