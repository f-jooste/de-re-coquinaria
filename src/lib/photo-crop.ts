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
