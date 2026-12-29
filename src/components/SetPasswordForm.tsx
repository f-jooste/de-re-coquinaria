import { useEffect, useState, type SyntheticEvent } from 'react';
import { withBase } from '../lib/base-path';
import { meetsPasswordRules, PASSWORD_RULES } from '../lib/password-rules';
import type { EmailLink, RecipeStore, SetPasswordResult } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import './LoginForm.css';

const WEAK = `That password is too weak. ${PASSWORD_RULES}`;

const FAILURE_MESSAGE: Record<Exclude<SetPasswordResult, 'saved' | 'invalid-link'>, string> = {
  'weak-password': WEAK,
  'same-password': 'That is your current password. Choose a different one.',
  unavailable: 'Could not save. Check your connection and try again.',
};

// Replaces the page, so Back does not return to a used link.
const goHome = () => window.location.replace(withBase('/'));

function readLink(search: string): EmailLink | null {
  const params = new URLSearchParams(search);
  const tokenHash = params.get('token_hash');
  const type = params.get('type');
  return tokenHash && (type === 'invite' || type === 'recovery') ? { tokenHash, type } : null;
}

interface Props {
  store?: RecipeStore;
  search?: string;
  onSaved?: () => void;
}

export default function SetPasswordForm({ store = getRecipeStore(), search, onSaved = goHome }: Props) {
  // undefined until the address has been read (always so in the static build).
  const [link, setLink] = useState<EmailLink | null | undefined>(undefined);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => setLink(readLink(search ?? window.location.search)), [search]);

  async function handleSubmit(event: SyntheticEvent) {
    event.preventDefault();
    if (!link) return;
    setError(null);
    if (password !== repeat) return setError('The passwords don’t match.');
    if (!meetsPasswordRules(password)) return setError(WEAK);

    setPending(true);
    const result = await store.setPassword(link, password);
    if (result === 'saved') return onSaved();
    setPending(false);
    if (result === 'invalid-link') setLink(null);
    else setError(FAILURE_MESSAGE[result]);
  }

  if (link === null) {
    return (
      <>
        <p role="alert">This link has expired or was already used.</p>
        <p><a href={withBase('/login/')}>Log in</a></p>
      </>
    );
  }

  return (
    <form className="login-form" method="post" onSubmit={handleSubmit}>
      <div>
        <label className="label" htmlFor="new-password">New password</label>
        <input id="new-password" className="input" type="password" autoComplete="new-password" required
          aria-describedby="password-rules" value={password} onChange={(event) => setPassword(event.target.value)} />
        <p id="password-rules">{PASSWORD_RULES}</p>
      </div>
      <div>
        <label className="label" htmlFor="repeat-password">Repeat new password</label>
        <input id="repeat-password" className="input" type="password" autoComplete="new-password" required
          value={repeat} onChange={(event) => setRepeat(event.target.value)} />
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {/* Disabled until hydrated, so an early tap cannot submit the form natively. */}
      <button type="submit" className="btn btn-primary" disabled={pending || link === undefined}>
        Save password
      </button>
    </form>
  );
}
