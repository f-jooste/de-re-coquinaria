import type { LogInResult, RecipeStore } from './recipe-store';

export interface AdminAccount {
  email: string;
  password: string;
}

// Test-only RecipeStore, holding its session in memory.
export class InMemoryRecipeStore implements RecipeStore {
  private loggedIn = false;
  private readonly listeners = new Set<(loggedIn: boolean) => void>();

  constructor(private readonly accounts: readonly AdminAccount[] = []) {}

  async logIn(email: string, password: string): Promise<LogInResult> {
    const known = this.accounts.some((a) => a.email === email && a.password === password);
    if (!known) return 'wrong-credentials';
    this.setLoggedIn(true);
    return 'ok';
  }

  async logOut(): Promise<void> {
    this.setLoggedIn(false);
  }

  async isLoggedIn(): Promise<boolean> {
    return this.loggedIn;
  }

  onSessionChange(listener: (loggedIn: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private setLoggedIn(loggedIn: boolean): void {
    this.loggedIn = loggedIn;
    this.listeners.forEach((listener) => listener(loggedIn));
  }
}
