// Where Hero Photo files live, the same for every RecipeStore and for the pages that show them.
export const PHOTO_BUCKET = 'recipe-photos';
export const ORIGINAL_BUCKET = 'recipe-originals';

export type PhotoWidth = 1200 | 400;

export const croppedFile = (heroPath: string, width: PhotoWidth) => `${heroPath}-${width}.jpg`;

// A Recipe's photo files, by the paths it stores; either may be missing.
export interface PhotoPaths {
  heroPath?: string | null;
  heroOriginalPath?: string | null;
}

export interface PhotoFile {
  bucket: string;
  name: string;
}

function photoFiles({ heroPath, heroOriginalPath }: PhotoPaths): PhotoFile[] {
  const files: PhotoFile[] = [];
  if (heroPath) {
    for (const width of [1200, 400] as const) files.push({ bucket: PHOTO_BUCKET, name: croppedFile(heroPath, width) });
  }
  if (heroOriginalPath) files.push({ bucket: ORIGINAL_BUCKET, name: heroOriginalPath });
  return files;
}

// The files `before` names that `after` no longer does. A new crop may keep the old original.
export function unusedFiles(before: PhotoPaths, after: PhotoPaths = {}): PhotoFile[] {
  const kept = new Set(photoFiles(after).map(({ bucket, name }) => `${bucket}/${name}`));
  return photoFiles(before).filter(({ bucket, name }) => !kept.has(`${bucket}/${name}`));
}

// New names for one photo. They are never reused, so a cache cannot hide a changed photo.
export const newPhotoPaths = () => ({ heroPath: crypto.randomUUID(), heroOriginalPath: `${crypto.randomUUID()}.jpg` });
