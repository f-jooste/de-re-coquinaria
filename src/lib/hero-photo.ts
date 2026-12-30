import { centreCrop, fitWithin, FULL_FRAME, type CropRect } from './photo-crop';
import type { NewPhoto } from './recipe-store';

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

// What storing a picked file takes, cropped to the centre.
export async function prepareHeroPhoto(decode: PhotoDecoder, file: Blob): Promise<NewPhoto> {
  const photo = await decode(file);
  try {
    const crop = centreCrop(photo.width, photo.height);
    const full = fitWithin(photo.width, photo.height, ORIGINAL_LONG_SIDE);
    // One at a time: a phone has little memory for canvases.
    const large = await photo.toJpeg(crop, 1200);
    const small = await photo.toJpeg(crop, 400);
    const original = await photo.toJpeg(FULL_FRAME, full.width);
    return { crop, large, small, original };
  } finally {
    photo.close();
  }
}
