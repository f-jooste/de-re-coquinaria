// Mirrors the Supabase project's password settings, so a password can be checked before it is sent.
export const PASSWORD_RULES = 'At least 10 characters, with a lowercase letter, an uppercase letter, a digit and a symbol.';

// The symbols Supabase counts; a space is not one.
const REQUIRED = [/[a-z]/, /[A-Z]/, /[0-9]/, /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/];

export const meetsPasswordRules = (password: string): boolean =>
  password.length >= 10 && REQUIRED.every((required) => required.test(password));
