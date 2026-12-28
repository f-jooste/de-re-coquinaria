import { useState, type SyntheticEvent } from 'react';
import { withBase } from '../lib/base-path';
import { emptyRecipeForm, parseRecipeForm, type RecipeFormFields } from '../lib/recipe-form';
import type { CategoryDefinition } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import { useLoggedIn } from './use-logged-in';
import './AddRecipeForm.css';

interface Props {
  categories: Pick<CategoryDefinition, 'slug' | 'name'>[];
  store?: RecipeStore;
}

type TextField = Exclude<keyof RecipeFormFields, 'categories'>;

export default function AddRecipeForm({ categories, store = getRecipeStore() }: Props) {
  const loggedIn = useLoggedIn(store);
  const [fields, setFields] = useState(emptyRecipeForm);
  const [problems, setProblems] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [savedTitle, setSavedTitle] = useState<string | null>(null);

  const bind = (name: TextField) => ({
    id: name,
    className: 'input',
    value: fields[name],
    onChange: (event: { target: { value: string } }) => setFields((f) => ({ ...f, [name]: event.target.value })),
  });

  function toggleCategory(slug: string) {
    setFields((f) => ({
      ...f,
      categories: f.categories.includes(slug) ? f.categories.filter((c) => c !== slug) : [...f.categories, slug],
    }));
  }

  async function handleSubmit(event: SyntheticEvent) {
    event.preventDefault();
    const parsed = parseRecipeForm(fields);
    if (!parsed.ok) {
      setProblems(parsed.problems);
      return;
    }
    setProblems([]);
    setPending(true);
    const result = await store.save(parsed.recipe).catch(() => ({ ok: false }) as const);
    setPending(false);
    if (!result.ok) {
      setProblems(['Could not save. Your text is still here: check your connection and try again.']);
      return;
    }
    setFields(emptyRecipeForm);
    setSavedTitle(parsed.recipe.title);
  }

  // A failed save must not unmount the typed text, even if the session lapsed; hence only an untouched form is replaced.
  if (!loggedIn && fields === emptyRecipeForm) {
    if (loggedIn === null) return null;
    return (
      <p>
        <a href={withBase('/login/')}>Log in</a> to add a Recipe.
      </p>
    );
  }

  if (savedTitle !== null) {
    return (
      <div className="add-recipe-saved">
        <p role="status">{`“${savedTitle}” is published. It will appear on the site after the next nightly build.`}</p>
        <button type="button" className="btn btn-secondary" onClick={() => setSavedTitle(null)}>
          Add another
        </button>
      </div>
    );
  }

  return (
    <form className="add-recipe-form" method="post" noValidate onSubmit={handleSubmit}>
      <div>
        <label className="label" htmlFor="title">Title <span className="req">*</span></label>
        <input {...bind('title')} />
      </div>
      <div>
        <label className="label" htmlFor="ingredients">Ingredients <span className="req">*</span></label>
        <p className="hint">One per line. End a line with “:” to make it a sub-heading.</p>
        <textarea {...bind('ingredients')} rows={8} />
      </div>
      <div>
        <label className="label" htmlFor="steps">Steps <span className="req">*</span></label>
        <p className="hint">One per line.</p>
        <textarea {...bind('steps')} rows={8} />
      </div>
      <fieldset className="add-recipe-categories">
        <legend className="label">Categories <span className="req">*</span></legend>
        {categories.map(({ slug, name }) => {
          const selected = fields.categories.includes(slug);
          return (
            <button key={slug} type="button" className={selected ? 'chip chip-lg chip-on' : 'chip chip-lg'}
              aria-pressed={selected} onClick={() => toggleCategory(slug)}>
              {name}
            </button>
          );
        })}
      </fieldset>
      <div>
        <label className="label" htmlFor="tags">Tags</label>
        <p className="hint">Separate with commas.</p>
        <input {...bind('tags')} autoCapitalize="none" />
      </div>
      <div className="add-recipe-numbers">
        <div>
          <label className="label" htmlFor="prepMinutes">Prep (min)</label>
          <input {...bind('prepMinutes')} inputMode="numeric" />
        </div>
        <div>
          <label className="label" htmlFor="cookMinutes">Cook (min)</label>
          <input {...bind('cookMinutes')} inputMode="numeric" />
        </div>
        <div>
          <label className="label" htmlFor="servings">Servings</label>
          <input {...bind('servings')} inputMode="numeric" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="notes">Notes</label>
        <textarea {...bind('notes')} rows={3} />
      </div>
      {problems.length > 0 && (
        <div className="err" role="alert">
          {problems.map((problem) => <p key={problem}>{problem}</p>)}
        </div>
      )}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        Publish
      </button>
    </form>
  );
}
