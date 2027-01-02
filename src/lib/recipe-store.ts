import type { Feedback } from './feedback';
import type { CropRect } from './photo-crop';
import type { Recipe } from './recipe-source';

export type LogInResult = 'ok' | 'wrong-credentials' | 'unavailable';

// The two parameters an invitation or password-reset email puts in its link.
export interface EmailLink {
  tokenHash: string;
  type: 'invite' | 'recovery';
}

export type RequestPasswordResetResult = 'sent' | 'unavailable';

export type SetPasswordResult = 'saved' | 'invalid-link' | 'weak-password' | 'same-password' | 'unavailable';

// What an Admin supplies; the store assigns the Slug and timestamps.
export type NewRecipe = Pick<
  Recipe,
  | 'title' | 'ingredients' | 'steps' | 'tags'
  | 'prepMinutes' | 'cookMinutes' | 'servings' | 'notes' | 'status'
> & {
  // Slugs, in any order.
  categories: string[];
};

// A 4:3 crop ready to store, JPEG at both sizes, and where it sits in the original.
export interface CroppedPhoto {
  large: Blob;
  small: Blob;
  crop: CropRect;
}

// A Hero Photo new to the store: a crop with its full frame, also JPEG.
export interface NewPhoto extends CroppedPhoto {
  original: Blob;
}

export type SaveResult = { ok: true; slug: string } | { ok: false };

// Everything an Admin does in the browser goes through this; UI code never calls Supabase directly.
export interface RecipeStore {
  logIn(email: string, password: string): Promise<LogInResult>;
  // Ends the session on this device only.
  logOut(): Promise<void>;
  isLoggedIn(): Promise<boolean>;
  // Emails a reset link if the address has an account; 'sent' does not say whether it does.
  requestPasswordReset(email: string): Promise<RequestPasswordResetResult>;
  // Uses up the link and logs in as its account, replacing any session here; the account's other sessions end.
  // A rejected password logs no one in, and the same link may be tried again on this store.
  setPassword(link: EmailLink, password: string): Promise<SetPasswordResult>;
  // Calls back on every log in and log out; returns the unsubscribe function.
  onSessionChange(listener: (loggedIn: boolean) => void): () => void;
  // The Recipe as it stands, Draft or Archived included; null if there is none. Throws if it cannot be read.
  getRecipeBySlug(slug: string): Promise<Recipe | null>;
  // For a logged-in Admin: every Recipe not Archived, Drafts included, newest first. Throws if they cannot be read.
  getAllRecipes(): Promise<Recipe[]>;
  // Creates the Recipe with its Categories and Tags, all or nothing. An existing Tag keeps its name.
  // Fails with an unknown Category or none. A failed save stores no Recipe, and removes the photo's files where it can.
  // Files a Recipe stops naming are deleted once it is written; failing to delete them fails nothing.
  save(recipe: NewRecipe, photo?: NewPhoto): Promise<SaveResult>;
  // Replaces every field of the Recipe at this Slug, all or nothing; the Slug never changes.
  // Fails with an unknown Category or none.
  // A photo replaces the one it has, null removes it, and without either it is kept.
  // A crop without an original adjusts the photo it has, and fails if it has none.
  update(slug: string, recipe: NewRecipe, photo?: NewPhoto | CroppedPhoto | null): Promise<SaveResult>;
  // For a logged-in Admin: a Hero Photo's uncropped original, by its heroOriginalPath. Throws if it cannot be read.
  getOriginalPhoto(originalPath: string): Promise<Blob>;
  // For a logged-in Admin: every Archived Recipe, newest first. Throws if they cannot be read.
  getArchivedRecipes(): Promise<Recipe[]>;
  // The next three answer false if nothing changed.
  // Archiving and restoring leave the Draft or Published status as it was.
  archive(slug: string): Promise<boolean>;
  restore(slug: string): Promise<boolean>;
  // Only an Archived Recipe can be deleted. Its photo's files go with it.
  deleteForever(slug: string): Promise<boolean>;
  // For a logged-in Admin: files Feedback as a GitHub issue. False if it was not sent, or its answer was lost.
  sendFeedback(feedback: Feedback): Promise<boolean>;
}
