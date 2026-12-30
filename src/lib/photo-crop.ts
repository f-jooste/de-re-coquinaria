// The arithmetic behind a Hero Photo's crop, kept apart from anything that touches pixels.

// A rectangle of a photo, as fractions of its width and height.
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const FULL_FRAME: CropRect = { x: 0, y: 0, width: 1, height: 1 };

const ASPECT = 4 / 3;

// The largest 4:3 rectangle in the middle of a photo of this size.
export function centreCrop(width: number, height: number): CropRect {
  const cropWidth = Math.min(1, (height * ASPECT) / width);
  const cropHeight = Math.min(1, width / ASPECT / height);
  return { x: (1 - cropWidth) / 2, y: (1 - cropHeight) / 2, width: cropWidth, height: cropHeight };
}

export const MAX_ZOOM = 4;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// The crop moved to here, or as near as keeps it inside the photo.
const inside = ({ x, y, width, height }: CropRect): CropRect => ({
  x: clamp(x, 0, 1 - width), y: clamp(y, 0, 1 - height), width, height,
});

// The crop after dragging the photo by (dx, dy), as shares of the frame's width and height.
export const panCrop = (crop: CropRect, dx: number, dy: number): CropRect =>
  inside({ ...crop, x: crop.x - dx * crop.width, y: crop.y - dy * crop.height });

// How far in a crop is: 1 shows as much as the frame can.
export const zoomOf = (width: number, height: number, crop: CropRect) => centreCrop(width, height).width / crop.width;

// The crop zoomed `factor` times about the point `at`, given as shares of the frame.
export function zoomCrop(width: number, height: number, crop: CropRect, factor: number, at = { x: 0.5, y: 0.5 }): CropRect {
  const zoom = zoomOf(width, height, crop);
  const scale = zoom / clamp(zoom * factor, 1, MAX_ZOOM);
  return inside({
    x: crop.x + at.x * crop.width * (1 - scale),
    y: crop.y + at.y * crop.height * (1 - scale),
    width: crop.width * scale,
    height: crop.height * scale,
  });
}

// The size with its long side brought down to `longSide`, if it is over.
export function fitWithin(width: number, height: number, longSide: number) {
  const scale = Math.min(1, longSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// What to draw: the source area (s) of a photo of this size, and the output (d) it fills at `outputWidth`.
export function cropPixels(width: number, height: number, crop: CropRect, outputWidth: number) {
  const sw = crop.width * width;
  const sh = crop.height * height;
  return { sx: crop.x * width, sy: crop.y * height, sw, sh, dw: outputWidth, dh: Math.max(1, Math.round((outputWidth * sh) / sw)) };
}
