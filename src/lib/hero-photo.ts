import { LARGE_PHOTO_WIDTH, SMALL_PHOTO_WIDTH } from './photo-files';
import { fitWithin, FULL_FRAME, type CropRect } from './photo-crop';
import type { CroppedPhoto } from './recipe-store';

export interface DecodedPhoto {
  // As displayed, with the camera's orientation applied.
  width: number;
  height: number;
  // The crop area as a JPEG `outputWidth` wide, carrying none of the file's metadata.
  toJpeg(crop: CropRect, outputWidth: number): Promise<Blob>;
  close(): void;
}

// Reads a file as a photo; rejects if it is not one the browser can read. Everything done to pixels is behind this.
export type PhotoDecoder = (file: Blob) => Promise<DecodedPhoto>;

const ORIGINAL_LONG_SIDE = 2400;

// What the crop tool needs of a picked file: its size, and the original to show and store.
export async function readPickedPhoto(decode: PhotoDecoder, file: Blob) {
  const photo = await decode(file);
  try {
    const full = fitWithin(photo.width, photo.height, ORIGINAL_LONG_SIDE);
    return { width: photo.width, height: photo.height, original: await photo.toJpeg(FULL_FRAME, full.width) };
  } finally {
    photo.close();
  }
}

// The two sizes of the crop to store.
export async function renderCrop(decode: PhotoDecoder, source: Blob, crop: CropRect): Promise<CroppedPhoto> {
  const photo = await decode(source);
  try {
    // One at a time: a phone has little memory for canvases.
    const large = await photo.toJpeg(crop, LARGE_PHOTO_WIDTH);
    const small = await photo.toJpeg(crop, SMALL_PHOTO_WIDTH);
    return { crop, large, small };
  } finally {
    photo.close();
  }
}
