import type { PhotoDecoder } from '../hero-photo';

// Stands in for the browser's image engine, which tests do not have. Every file is a 4000 by 2000 photo,
// except one holding "not a photo"; each rendered "JPEG" says what it was rendered from.
export const fakePhotoDecoder: PhotoDecoder = async (file) => {
  const content = await file.text();
  if (content === 'not a photo') throw new Error('unreadable');
  return {
    width: 4000,
    height: 2000,
    toJpeg: async (crop, width) => {
      const turned = crop.rotation ? ` turned ${crop.rotation}` : '';
      return new Blob([`${content} at ${width} from x=${crop.x.toFixed(3)}${turned}`], { type: 'image/jpeg' });
    },
    close: () => {},
  };
};
