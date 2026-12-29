import { useState } from 'react';
import './PasswordField.css';

interface Props {
  id: string;
  label: string;
  autoComplete: 'current-password' | 'new-password';
  value: string;
  onChange: (value: string) => void;
  describedBy?: string;
}

// A labelled password input with a button to reveal what was typed.
export default function PasswordField({ id, label, autoComplete, value, onChange, describedBy }: Props) {
  const [shown, setShown] = useState(false);
  const action = shown ? 'Hide' : 'Show';

  return (
    <>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="password-field">
        {/* As plain text it must not be auto-capitalised or sent to a spell checker. */}
        <input id={id} className="input" type={shown ? 'text' : 'password'} autoComplete={autoComplete} required
          autoCapitalize="none" spellCheck={false} aria-describedby={describedBy}
          value={value} onChange={(event) => onChange(event.target.value)} />
        <button type="button" className="btn btn-secondary" aria-label={`${action} ${label.toLowerCase()}`}
          onClick={() => setShown(!shown)}>
          {action}
        </button>
      </div>
    </>
  );
}
