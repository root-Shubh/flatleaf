import { useState, type PointerEvent } from "react";
import type { Point, Quad } from "../imaging/types";

const NAMES = ["Top left", "Top right", "Bottom right", "Bottom left"];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ZOOM = 3;
const LENS = 120;

/** The photo with four draggable corners and a magnifier while dragging. */
export function Crop({
  url,
  quad,
  onChange,
}: {
  url?: string;
  quad: Quad;
  onChange(q: Quad): void;
}) {
  const [drag, setDrag] = useState<{ corner: number; width: number; height: number } | null>(null);

  const place = (index: number, point: Point) => {
    const next = [...quad] as Quad;
    next[index] = { x: clamp(point.x), y: clamp(point.y) };
    onChange(next);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const box = event.currentTarget.getBoundingClientRect();
    place(drag.corner, {
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
    });
  };

  const lens = drag ? quad[drag.corner]! : null;

  return (
    <div
      className="crop"
      onPointerMove={move}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
    >
      <img src={url} alt="Photo to crop" draggable={false} />
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        <polygon points={quad.map((p) => `${p.x},${p.y}`).join(" ")} />
      </svg>
      {quad.map((p, i) => (
        <button
          key={i}
          className="handle"
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          aria-label={`${NAMES[i]} corner`}
          onPointerDown={(event) => {
            event.currentTarget.releasePointerCapture?.(event.pointerId);
            const frame = event.currentTarget.parentElement!;
            setDrag({ corner: i, width: frame.clientWidth, height: frame.clientHeight });
          }}
          onKeyDown={(event) => {
            const moves: Record<string, [number, number]> = {
              ArrowLeft: [-0.01, 0],
              ArrowRight: [0.01, 0],
              ArrowUp: [0, -0.01],
              ArrowDown: [0, 0.01],
            };
            const step = moves[event.key];
            if (step) place(i, { x: p.x + step[0], y: p.y + step[1] });
          }}
        />
      ))}
      {drag && lens && url && (
        <div
          className="lens"
          style={{
            [lens.x < 0.5 ? "right" : "left"]: 4,
            backgroundImage: `url(${url})`,
            backgroundSize: `${drag.width * ZOOM}px auto`,
            backgroundPosition: `${LENS / 2 - lens.x * drag.width * ZOOM}px ${
              LENS / 2 - lens.y * drag.height * ZOOM
            }px`,
          }}
        />
      )}
    </div>
  );
}
