// Where Hero Photo files live, the same for every RecipeStore and for the pages that show them.
export const PHOTO_BUCKET = 'recipe-photos';
export const ORIGINAL_BUCKET = 'recipe-originals';

export type PhotoWidth = 1200 | 400;

export const croppedFile = (heroPath: string, width: PhotoWidth) => `${heroPath}-${width}.jpg`;

// New names for one photo. They are never reused, so a cache cannot hide a changed photo.
export const newPhotoPaths = () => ({ heroPath: crypto.randomUUID(), heroOriginalPath: `${crypto.randomUUID()}.jpg` });
