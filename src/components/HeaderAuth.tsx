import { useState } from 'react';
import { withBase } from '../lib/base-path';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import { useLoggedIn } from './use-logged-in';

interface Props {
  store?: RecipeStore;
}

// The header's session control. Renders "Log in" until a session is known, which is what a Visitor keeps.
export default function HeaderAuth({ store = getRecipeStore() }: Props) {
  const loggedIn = useLoggedIn(store);

  const [failed, setFailed] = useState(false);

  async function handleLogOut() {
    setFailed(false);
    try {
      await store.logOut();
    } catch {
      setFailed(true);
    }
  }

  if (loggedIn) {
    return (
      <>
        <a className="btn btn-ghost" href={withBase('/feedback/')}>
          Feedback
        </a>
        <a className="btn btn-ghost" href={withBase('/archived/')}>
          Archived
        </a>
        <button type="button" className="btn btn-ghost" onClick={handleLogOut}>
          Log out
        </button>
        {failed && <span className="err" role="alert">Could not log out. Try again.</span>}
      </>
    );
  }

  return (
    <a className="btn btn-ghost" href={withBase('/login/')}>
      Log in
    </a>
  );
}
