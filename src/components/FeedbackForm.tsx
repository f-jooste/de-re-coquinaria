import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { withBase } from '../lib/base-path';
import {
  ALL_FEEDBACK_URL, emptyFeedback, FEEDBACK_AREAS, MAX_TEXT, MAX_TITLE, parseFeedback, type FeedbackArea, type FeedbackType,
} from '../lib/feedback';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import { useLoggedIn } from './use-logged-in';
import './FeedbackForm.css';

const TYPES: { type: FeedbackType; label: string }[] = [
  { type: 'bug', label: 'Bug' },
  { type: 'feature request', label: 'Feature request' },
];

interface Props {
  store?: RecipeStore;
}

// The Feedback page, for Admins only: the form, then the Sent page.
export default function FeedbackForm({ store = getRecipeStore() }: Props) {
  const loggedIn = useLoggedIn(store);
  const [fields, setFields] = useState(emptyFeedback);
  const [problems, setProblems] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  const bind = (name: 'title' | 'wanted' | 'context') => ({
    id: name,
    name,
    className: 'input',
    value: fields[name],
    onChange: (event: { target: { value: string } }) => setFields((f) => ({ ...f, [name]: event.target.value })),
  });

  function toggleArea(area: FeedbackArea) {
    setFields((f) => ({
      ...f,
      areas: f.areas.includes(area) ? f.areas.filter((a) => a !== area) : [...f.areas, area],
    }));
  }

  async function handleSubmit(event: SyntheticEvent) {
    event.preventDefault();
    // Enter gets past a disabled button.
    if (pending) return;
    const parsed = parseFeedback(fields);
    if (!parsed.ok) {
      setProblems(parsed.problems);
      return;
    }
    setProblems([]);
    setPending(true);
    const arrived = await store.sendFeedback(parsed.feedback).catch(() => false);
    setPending(false);
    if (arrived) setSent(true);
    else setProblems(['Could not send. Your text is still here: check your connection and try again.']);
  }

  if (sent) return <Sent />;

  // A failed send must not unmount the typed text, even if the session lapsed; hence only an untouched form is replaced.
  if (!loggedIn && fields === emptyFeedback) {
    return loggedIn === null ? null : (
      <p>
        <a href={withBase('/login/')}>Log in</a> to send Feedback.
      </p>
    );
  }

  return (
    <form className="feedback-form" method="post" noValidate onSubmit={handleSubmit}>
      <p className="hint">
        Anyone can read what you write here: it is public. Your name is not sent, so leave out private details. Text only.
      </p>
      <fieldset className="feedback-choices">
        <legend className="label">Type <span className="req">*</span></legend>
        {TYPES.map(({ type, label }) => (
          <label key={type} className="chip chip-lg">
            <input type="radio" name="type" checked={fields.type === type}
              onChange={() => setFields((f) => ({ ...f, type }))} />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset className="feedback-choices">
        <legend className="label">What is it about? <span className="req">*</span></legend>
        {FEEDBACK_AREAS.map((area) => (
          <label key={area} className="chip chip-lg">
            <input type="checkbox" checked={fields.areas.includes(area)} onChange={() => toggleArea(area)} />
            {area}
          </label>
        ))}
      </fieldset>
      <div>
        <label className="label" htmlFor="title">Title <span className="req">*</span></label>
        <input {...bind('title')} maxLength={MAX_TITLE} />
      </div>
      <div>
        <label className="label" htmlFor="wanted">What do you want? <span className="req">*</span></label>
        <textarea {...bind('wanted')} rows={5} maxLength={MAX_TEXT} />
      </div>
      <div>
        <label className="label" htmlFor="context">
          When would you use it, or what happened? <span className="req">*</span>
        </label>
        <textarea {...bind('context')} rows={5} maxLength={MAX_TEXT} />
      </div>
      {problems.length > 0 && (
        <div className="err" role="alert">
          {problems.map((problem) => <p key={problem}>{problem}</p>)}
        </div>
      )}
      <button type="submit" className="btn btn-primary" disabled={pending}>Send</button>
    </form>
  );
}

function Sent() {
  const heading = useRef<HTMLHeadingElement>(null);
  // The Send button is gone and the page may be scrolled past this, so bring the reader here.
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="feedback-sent">
      <h2 ref={heading} tabIndex={-1}>Sent</h2>
      <p>Thank you. Your Feedback has arrived.</p>
      <div className="feedback-sent-actions">
        <a className="btn btn-primary" href={withBase('/')}>Back to home</a>
        <a className="btn btn-secondary" href={ALL_FEEDBACK_URL}>See all feedback</a>
      </div>
    </div>
  );
}
