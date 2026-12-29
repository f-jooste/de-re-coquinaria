import { AuthApiError, AuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { SupabaseRecipeStore } from './supabase-recipe-store';

// Errors a local Supabase cannot be made to give on demand, so auth is stubbed.
const answering = (error: Error | null) =>
  new SupabaseRecipeStore({ auth: { resetPasswordForEmail: async () => ({ error }) } } as unknown as SupabaseClient);

describe('SupabaseRecipeStore: requesting a password reset', () => {
  it.each([
    ['no error', null, 'sent'],
    // Only an address with an account can reach the email limit.
    ['the email rate limit', new AuthApiError('limit', 429, 'over_email_send_rate_limit'), 'sent'],
    ['no connection', new AuthRetryableFetchError('offline', 0), 'unavailable'],
  ])('answers for %s', async (_, error, result) => {
    expect(await answering(error).requestPasswordReset('admin@example.test')).toBe(result);
  });
});
