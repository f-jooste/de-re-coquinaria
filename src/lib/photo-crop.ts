// The arithmetic behind a Hero Photo's crop, kept apart from anything that touches pixels.

export type Rotation = 0 | 90 | 180 | 270;

// A rectangle of a photo, as fractions of its width and height once turned.
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
  // Degrees clockwise the photo is turned before it is cropped. A photo never turned may have none.
  rotation?: Rotation;
}

export const rotationOf = (crop: CropRect): Rotation => crop.rotation ?? 0;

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
const inside = (crop: CropRect): CropRect => ({
  ...crop, x: clamp(crop.x, 0, 1 - crop.width), y: clamp(crop.y, 0, 1 - crop.height),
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
    ...crop,
    x: crop.x + at.x * crop.width * (1 - scale),
    y: crop.y + at.y * crop.height * (1 - scale),
    width: crop.width * scale,
    height: crop.height * scale,
  });
}

const isSideways = (rotation: Rotation) => rotation % 180 !== 0;

// The size of a photo once turned.
export const turnedSize = (width: number, height: number, rotation: Rotation) =>
  isSideways(rotation) ? { width: height, height: width } : { width, height };

// Where to lay out the unturned photo so that, turned about its own middle, its crop fills a 4:3 frame.
// All are percentages of the frame's width or height.
export function framePlacement(crop: CropRect) {
  const { x, y, width, height } = crop;
  const box = { width: 100 / width, height: 100 / height, left: (-100 * x) / width, top: (-100 * y) / height };
  // The sides swap, and with them which side of the frame each is a percentage of.
  const laid = isSideways(rotationOf(crop)) ? { width: box.height / ASPECT, height: box.width * ASPECT } : box;
  return {
    width: laid.width,
    height: laid.height,
    left: box.left + (box.width - laid.width) / 2,
    top: box.top + (box.height - laid.height) / 2,
  };
}

// Where a rectangle of a photo lands after this many clockwise quarter turns of the photo.
function turnRect(rect: CropRect, quarters: number) {
  let { x, y, width, height } = rect;
  for (let i = 0; i < quarters; i++) [x, y, width, height] = [1 - y - height, x, height, width];
  return { x, y, width, height };
}

// Whether this is the crop a photo starts with. A stored original's size is rounded, so within a pixel counts.
function isCentreCrop(width: number, height: number, crop: CropRect) {
  const centre = centreCrop(width, height);
  const pixel = 1 / Math.min(width, height);
  return (['x', 'y', 'width', 'height'] as const).every((key) => Math.abs(crop[key] - centre[key]) <= pixel);
}

// The crop after clockwise quarter turns of a photo, whose unturned size this is.
// The crop it started with is centred again. Any other keeps its middle, and widens to 4:3 as far as the photo reaches.
export function turnCrop(width: number, height: number, crop: CropRect, quarters: number): CropRect {
  const turns = quarters % 4;
  if (turns === 0) return crop;
  const before = turnedSize(width, height, rotationOf(crop));
  const rotation = ((rotationOf(crop) + turns * 90) % 360) as Rotation;
  const after = turnedSize(width, height, rotation);
  const widest = centreCrop(after.width, after.height);
  if (isCentreCrop(before.width, before.height, crop)) return { ...widest, rotation };

  const area = turnRect(crop, turns);
  if (turns === 2) return { ...area, rotation };
  const cropHeight = Math.min(area.height, widest.height);
  const cropWidth = widest.width * (cropHeight / widest.height);
  return inside({
    x: area.x + (area.width - cropWidth) / 2,
    y: area.y + (area.height - cropHeight) / 2,
    width: cropWidth,
    height: cropHeight,
    rotation,
  });
}

// The size with its long side brought down to `longSide`, if it is over.
export function fitWithin(width: number, height: number, longSide: number) {
  const scale = Math.min(1, longSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// What to draw: the source area (s) of a photo of this size, unturned, and the output (d) it fills once turned, at `outputWidth`.
export function cropPixels(width: number, height: number, crop: CropRect, outputWidth: number) {
  const source = turnRect(crop, (4 - rotationOf(crop) / 90) % 4);
  const sw = source.width * width;
  const sh = source.height * height;
  const shown = turnedSize(sw, sh, rotationOf(crop));
  return {
    sx: source.x * width, sy: source.y * height, sw, sh,
    dw: outputWidth, dh: Math.max(1, Math.round((outputWidth * shown.height) / shown.width)),
  };
}
