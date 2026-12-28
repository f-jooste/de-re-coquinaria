import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabase-client';
import type { LogInResult, RecipeStore } from './recipe-store';

// The session lives in the client's storage (localStorage in a browser), so it survives restarts.
export class SupabaseRecipeStore implements RecipeStore {
  constructor(private readonly client: SupabaseClient = supabase) {}

  async logIn(email: string, password: string): Promise<LogInResult> {
    try {
      const { error } = await this.client.auth.signInWithPassword({ email, password });
      if (!error) return 'ok';
      return error.code === 'invalid_credentials' ? 'wrong-credentials' : 'unavailable';
    } catch {
      // auth-js rethrows non-auth errors, such as a failed storage write.
      return 'unavailable';
    }
  }

  async logOut(): Promise<void> {
    // 'local', not the default 'global': logging out a shared device must not log out the Admin's own phone.
    const { error } = await this.client.auth.signOut({ scope: 'local' });
    if (error) throw new Error(`Supabase: failed to log out: ${error.message}`);
  }

  async isLoggedIn(): Promise<boolean> {
    const { data } = await this.client.auth.getSession();
    return data.session !== null;
  }

  onSessionChange(listener: (loggedIn: boolean) => void): () => void {
    const { data } = this.client.auth.onAuthStateChange((_event, session) => listener(session !== null));
    return () => data.subscription.unsubscribe();
  }
}
