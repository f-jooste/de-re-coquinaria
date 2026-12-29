import { useRef, useState, type SyntheticEvent } from 'react';
import { withBase } from '../lib/base-path';
import type { LogInResult, RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import PasswordField from './PasswordField';
import { useLoggedIn } from './use-logged-in';
import './LoginForm.css';

const FAILURE_MESSAGE: Record<Exclude<LogInResult, 'ok'>, string> = {
  'wrong-credentials': 'Wrong email or password.',
  unavailable: 'Could not log in. Check your connection and try again.',
};

const RESET_SENT = 'If that email has an account, a reset link is on its way';
const RESET_NEEDS_EMAIL = 'Enter your email first';
const RESET_FAILED = 'Could not send the link. Check your connection and try again.';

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
  const [resetPending, setResetPending] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: SyntheticEvent) {
    event.preventDefault();
    setError(null);
    setResetSent(false);
    setPending(true);
    const result = await store.logIn(email, password);
    setPending(false);
    if (result === 'ok') onLoggedIn();
    else setError(FAILURE_MESSAGE[result]);
  }

  async function handleForgotPassword() {
    setError(null);
    setResetSent(false);
    if (!email.trim()) return setError(RESET_NEEDS_EMAIL);
    // Outside a submit the browser does not check the address, so ask it to.
    if (!emailInput.current?.reportValidity()) return;
    setResetPending(true);
    const result = await store.requestPasswordReset(email);
    setResetPending(false);
    if (result === 'sent') setResetSent(true);
    else setError(RESET_FAILED);
  }

  if (loggedIn) {
    return <p>You are logged in.</p>;
  }

  return (
    <form className="login-form" method="post" onSubmit={handleSubmit}>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input ref={emailInput} id="email" className="input" type="email" autoComplete="username" required
          value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      <div>
        <PasswordField id="password" label="Password" autoComplete="current-password"
          value={password} onChange={setPassword} />
        <button type="button" className="forgot-password" disabled={resetPending || loggedIn === null}
          onClick={handleForgotPassword}>
          Forgot password?
        </button>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {resetSent && <p role="status">{RESET_SENT}</p>}
      {/* Disabled until hydrated, so an early tap cannot submit the form natively. */}
      <button type="submit" className="btn btn-primary" disabled={pending || loggedIn === null}>
        Log in
      </button>
    </form>
  );
}
