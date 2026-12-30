import type { HeroPhoto } from './recipe-source';
import type { CroppedPhoto, NewPhoto } from './recipe-store';

// Where Hero Photo files live, the same for every RecipeStore and for the pages that show them.
export const PHOTO_BUCKET = 'recipe-photos';
export const ORIGINAL_BUCKET = 'recipe-originals';

export const LARGE_PHOTO_WIDTH = 1200;
export const SMALL_PHOTO_WIDTH = 400;

export type PhotoWidth = typeof LARGE_PHOTO_WIDTH | typeof SMALL_PHOTO_WIDTH;

export const croppedFile = (heroPath: string, width: PhotoWidth) => `${heroPath}-${width}.jpg`;

// A Recipe's photo files, by the paths it stores.
export type PhotoPaths = Pick<HeroPhoto, 'path' | 'originalPath'>;

export interface PhotoFile {
  bucket: string;
  name: string;
}

function photoFiles(paths: PhotoPaths | null): PhotoFile[] {
  if (!paths) return [];
  return [
    ...([LARGE_PHOTO_WIDTH, SMALL_PHOTO_WIDTH] as const).map((width) => ({ bucket: PHOTO_BUCKET, name: croppedFile(paths.path, width) })),
    { bucket: ORIGINAL_BUCKET, name: paths.originalPath },
  ];
}

// The files `before` names that `after` no longer does. A new crop may keep the old original.
export function unusedFiles(before: PhotoPaths | null, after: PhotoPaths | null = null): PhotoFile[] {
  const kept = new Set(photoFiles(after).map(({ bucket, name }) => `${bucket}/${name}`));
  return photoFiles(before).filter(({ bucket, name }) => !kept.has(`${bucket}/${name}`));
}

// What storing a photo takes: the files to upload, and the Hero Photo the Recipe then names.
// Names are never reused, so a cache cannot hide a changed photo.
// `currentOriginal` is the original a crop on its own belongs to.
export function photoUpload(photo: NewPhoto | CroppedPhoto, currentOriginal?: string) {
  const path = crypto.randomUUID();
  const originalPath = 'original' in photo ? `${crypto.randomUUID()}.jpg` : currentOriginal!;
  const files = [
    { bucket: PHOTO_BUCKET, name: croppedFile(path, LARGE_PHOTO_WIDTH), blob: photo.large },
    { bucket: PHOTO_BUCKET, name: croppedFile(path, SMALL_PHOTO_WIDTH), blob: photo.small },
    ...('original' in photo ? [{ bucket: ORIGINAL_BUCKET, name: originalPath, blob: photo.original }] : []),
  ];
  return { hero: { path, originalPath, crop: photo.crop }, files };
}
