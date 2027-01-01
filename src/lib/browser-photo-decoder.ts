import type { PhotoDecoder } from './hero-photo';
import { cropPixels, rotationOf, turnedSize } from './photo-crop';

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
      // Turned about the middle of the output, where a sideways photo is drawn with its sides swapped.
      const drawn = turnedSize(dw, dh, rotationOf(crop));
      context.translate(dw / 2, dh / 2);
      context.rotate((rotationOf(crop) * Math.PI) / 180);
      context.drawImage(bitmap, sx, sy, sw, sh, -drawn.width / 2, -drawn.height / 2, drawn.width, drawn.height);
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no JPEG'))), 'image/jpeg', QUALITY),
      );
    },
    close: () => bitmap.close(),
  };
};
