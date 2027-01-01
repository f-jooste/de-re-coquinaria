import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { MAX_ZOOM, panCrop, turnedSize, zoomCrop, zoomOf, type CropRect } from '../lib/photo-crop';
import './CropFrame.css';

interface Props {
  src: string;
  // The photo's own size, unturned.
  width: number;
  height: number;
  crop: CropRect;
  onChange: (change: (crop: CropRect) => CropRect) => void;
  onRotate: () => void;
}

const KEY_PAN = 0.05;
const KEY_ZOOM = 1.1;
// Zoom per pixel of wheel travel, as an exponent.
const WHEEL_ZOOM = 0.002;

const ARROWS: Record<string, [number, number]> = {
  // The arrows move the frame over the photo, so the photo goes the other way.
  ArrowLeft: [KEY_PAN, 0], ArrowRight: [-KEY_PAN, 0], ArrowUp: [0, KEY_PAN], ArrowDown: [0, -KEY_PAN],
};

interface Point {
  x: number;
  y: number;
}

// Midway between the pointers, and how far apart the first two are.
function grip(points: Point[]) {
  const [a, b = a] = points;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) };
}

// Lays the photo out so that the crop fills the frame.
function placement({ x, y, width, height, rotation = 0 }: CropRect): CSSProperties {
  const box = { width: 100 / width, height: 100 / height, left: (-100 * x) / width, top: (-100 * y) / height };
  // CSS turns an image about its middle after laying it out, so a sideways one is laid out with its sides swapped.
  // Percentages are of the frame's sides, which are 4 to 3.
  const laid = rotation % 180 === 0 ? box : { width: (box.height * 3) / 4, height: (box.width * 4) / 3 };
  return {
    width: `${laid.width}%`,
    height: `${laid.height}%`,
    left: `${box.left + (box.width - laid.width) / 2}%`,
    top: `${box.top + (box.height - laid.height) / 2}%`,
    transform: rotation ? `rotate(${rotation}deg)` : undefined,
  };
}

// A fixed 4:3 window on a photo, which is dragged, zoomed and turned beneath it.
export default function CropFrame({ src, crop, onChange, onRotate, ...photo }: Props) {
  const { width, height } = turnedSize(photo.width, photo.height, crop.rotation);
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());

  // Where a point on screen falls in the frame, as shares of it.
  function shares(x: number, y: number) {
    const box = frame.current!.getBoundingClientRect();
    return { x: (x - box.left) / box.width, y: (y - box.top) / box.height };
  }

  const zoom = (factor: number, at?: Point) => onChange((c) => zoomCrop(width, height, c, factor, at));

  // React's own wheel listener is passive, so it cannot stop the page scrolling.
  useLayoutEffect(() => {
    const element = frame.current!;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoom(Math.exp(-event.deltaY * WHEEL_ZOOM), shares(event.clientX, event.clientY));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  });

  function down(event: PointerEvent) {
    // A third finger would only confuse the pinch.
    if (pointers.current.size >= 2 || event.button > 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function move(event: PointerEvent) {
    if (!pointers.current.has(event.pointerId)) return;
    const before = grip([...pointers.current.values()]);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = grip([...pointers.current.values()]);
    const from = shares(before.x, before.y);
    const to = shares(after.x, after.y);
    onChange((c) => panCrop(c, to.x - from.x, to.y - from.y));
    if (before.spread > 0 && after.spread > 0) zoom(after.spread / before.spread, to);
  }

  const up = (event: PointerEvent) => void pointers.current.delete(event.pointerId);

  function key(event: KeyboardEvent) {
    // The browser's own zoom keeps its shortcuts.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const arrow = ARROWS[event.key];
    if (arrow) onChange((c) => panCrop(c, ...arrow));
    else if (event.key === '+' || event.key === '=') zoom(KEY_ZOOM);
    else if (event.key === '-') zoom(1 / KEY_ZOOM);
    else return;
    event.preventDefault();
  }

  return (
    <div className="crop-tool">
      <div ref={frame} className="crop-frame" role="group" tabIndex={0}
        aria-label="Crop: drag or use the arrow keys to move, pinch or press + and - to zoom"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
        onKeyDown={key}>
        <img src={src} alt="Preview of the cropped photo" draggable={false} style={placement(crop)} />
      </div>
      <label className="crop-zoom">
        <span className="hint">Zoom</span>
        <input type="range" min={1} max={MAX_ZOOM} step="any" value={zoomOf(width, height, crop)}
          onChange={(event) => {
            const wanted = Number(event.target.value);
            onChange((c) => zoomCrop(width, height, c, wanted / zoomOf(width, height, c)));
          }} />
      </label>
      <button type="button" className="chip chip-lg" onClick={onRotate}>Rotate</button>
    </div>
  );
}
