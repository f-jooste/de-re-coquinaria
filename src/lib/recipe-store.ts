export type LogInResult = 'ok' | 'wrong-credentials' | 'unavailable';

// Everything an Admin does in the browser goes through this; UI code never calls Supabase directly.
export interface RecipeStore {
  logIn(email: string, password: string): Promise<LogInResult>;
  // Ends the session on this device only.
  logOut(): Promise<void>;
  isLoggedIn(): Promise<boolean>;
  // Calls back on every log in and log out; returns the unsubscribe function.
  onSessionChange(listener: (loggedIn: boolean) => void): () => void;
}
