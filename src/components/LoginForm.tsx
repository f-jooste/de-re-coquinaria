import { useState, type SyntheticEvent } from 'react';
import { withBase } from '../lib/base-path';
import type { LogInResult, RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import { useLoggedIn } from './use-logged-in';
import './LoginForm.css';

const FAILURE_MESSAGE: Record<Exclude<LogInResult, 'ok'>, string> = {
  'wrong-credentials': 'Wrong email or password.',
  unavailable: 'Could not log in. Check your connection and try again.',
};

const goHome = () => window.location.assign(withBase('/'));

interface Props {
  store?: RecipeStore;
  onLoggedIn?: () => void;
}

export default function LoginForm({ store = getRecipeStore(), onLoggedIn = goHome }: Props) {
  const loggedIn = useLoggedIn(store);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: SyntheticEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const result = await store.logIn(email, password);
    setPending(false);
    if (result === 'ok') onLoggedIn();
    else setError(FAILURE_MESSAGE[result]);
  }

  if (loggedIn) {
    return <p>You are logged in.</p>;
  }

  return (
    <form className="login-form" method="post" onSubmit={handleSubmit}>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" className="input" type="email" autoComplete="username" required
          value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" className="input" type="password" autoComplete="current-password" required
          value={password} onChange={(event) => setPassword(event.target.value)} />
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {/* Disabled until hydrated, so an early tap cannot submit the form natively. */}
      <button type="submit" className="btn btn-primary" disabled={pending || loggedIn === null}>
        Log in
      </button>
    </form>
  );
}
