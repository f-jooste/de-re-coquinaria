import type { PhotoDecoder } from './hero-photo';
import { cropPixels } from './photo-crop';

const QUALITY = 0.85;

// The browser's own image engine. Drawing to a canvas and re-encoding is what drops the metadata, location included.
export const decodePhotoInBrowser: PhotoDecoder = async (file) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  return {
    width: bitmap.width,
    height: bitmap.height,
    async toJpeg(crop, outputWidth) {
      const { sx, sy, sw, sh, dw, dh } = cropPixels(bitmap.width, bitmap.height, crop, outputWidth);
      const canvas = document.createElement('canvas');
      canvas.width = dw;
      canvas.height = dh;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no canvas');
      // JPEG has no transparency, and would turn it black.
      context.fillStyle = '#fff';
      context.fillRect(0, 0, dw, dh);
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, dw, dh);
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no JPEG'))), 'image/jpeg', QUALITY),
      );
    },
    close: () => bitmap.close(),
  };
};
