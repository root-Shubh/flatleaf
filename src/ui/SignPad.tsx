import { useRef, useState, type PointerEvent } from "react";

const STORE = "flatleaf.signature";

export interface Signature {
  png: string;
  /** Width over height. */
  aspect: number;
}

export const savedSignature = (): Signature | null =>
  JSON.parse(localStorage.getItem(STORE) ?? "null") as Signature | null;

/** Cuts the drawing down to the ink, so that it can be placed tightly. */
function trimmed(canvas: HTMLCanvasElement, box: number[]): Signature {
  const [left, top, right, bottom] = box as [number, number, number, number];
  const out = document.createElement("canvas");
  out.width = Math.ceil(right - left) + 12;
  out.height = Math.ceil(bottom - top) + 12;
  out.getContext("2d")!.drawImage(canvas, 6 - left, 6 - top);
  return { png: out.toDataURL("image/png"), aspect: out.width / out.height };
}

/** Draw a signature with a finger or pen. The last one stays on the device for next time. */
export function SignPad({ onDone, onCancel }: { onDone(s: Signature): void; onCancel(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const box = useRef([Infinity, Infinity, -Infinity, -Infinity]);
  const [inked, setInked] = useState(false);
  const saved = savedSignature();

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const frame = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - frame.left) / frame.width) * event.currentTarget.width,
      y: ((event.clientY - frame.top) / frame.height) * event.currentTarget.height,
    };
  };
  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const context = canvas.current!.getContext("2d")!;
    context.strokeStyle = "#10205c";
    context.lineWidth = 6;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    const [l, t, r, b] = box.current as [number, number, number, number];
    box.current = [Math.min(l, to.x), Math.min(t, to.y), Math.max(r, to.x), Math.max(b, to.y)];
    setInked(true);
  };
  const clear = () => {
    canvas.current!.getContext("2d")!.clearRect(0, 0, 900, 500);
    box.current = [Infinity, Infinity, -Infinity, -Infinity];
    setInked(false);
  };
  const use = () => {
    const signature = trimmed(canvas.current!, box.current);
    localStorage.setItem(STORE, JSON.stringify(signature));
    onDone(signature);
  };

  return (
    <div className="backdrop">
      <div className="panel" role="dialog" aria-label="Signature">
        <h3>Sign below</h3>
        <canvas
          ref={canvas}
          className="pad"
          width={900}
          height={500}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture?.(event.pointerId);
            last.current = point(event);
            stroke(last.current, last.current);
          }}
          onPointerMove={(event) => {
            if (!last.current) return;
            const next = point(event);
            stroke(last.current, next);
            last.current = next;
          }}
          onPointerUp={() => (last.current = null)}
          onPointerCancel={() => (last.current = null)}
        />
        <div className="row">
          <button onClick={onCancel}>Cancel</button>
          <button onClick={clear}>Clear</button>
          {saved && !inked && <button onClick={() => onDone(saved)}>Use last</button>}
          <button className="primary" disabled={!inked} onClick={use}>
            Place
          </button>
        </div>
      </div>
    </div>
  );
}
