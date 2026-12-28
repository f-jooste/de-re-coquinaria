import { useState, type SyntheticEvent } from 'react';
import { withBase } from '../lib/base-path';
import { emptyRecipeForm, parseRecipeForm, type RecipeFormFields } from '../lib/recipe-form';
import type { CategoryDefinition } from '../lib/recipe-source';
import type { NewRecipe, RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import { useLoggedIn } from './use-logged-in';
import './AddRecipeForm.css';

interface Props {
  categories: Pick<CategoryDefinition, 'slug' | 'name'>[];
  store?: RecipeStore;
  navigate?: (url: string) => void;
}

type TextField = Exclude<keyof RecipeFormFields, 'categories'>;

// Replaces the history entry, so Back from the new Recipe does not return to a spent form.
const openPage = (url: string) => window.location.replace(url);

export default function AddRecipeForm({ categories, store = getRecipeStore(), navigate = openPage }: Props) {
  const loggedIn = useLoggedIn(store);
  const [fields, setFields] = useState(emptyRecipeForm);
  const [problems, setProblems] = useState<string[]>([]);
  const [pending, setPending] = useState(false);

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

  async function save(status: NewRecipe['status']) {
    const parsed = parseRecipeForm(fields, status);
    if (!parsed.ok) {
      setProblems(parsed.problems);
      return;
    }
    setProblems([]);
    setPending(true);
    const result = await store.save(parsed.recipe).catch(() => ({ ok: false }) as const);
    if (!result.ok) {
      setPending(false);
      setProblems(['Could not save. Your text is still here: check your connection and try again.']);
      return;
    }
    // Still pending, so a second tap cannot save twice while the page loads.
    navigate(withBase(`/recipes/${result.slug}/`));
  }

  function handleSubmit(event: SyntheticEvent) {
    event.preventDefault();
    void save('published');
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
      <div className="add-recipe-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          Publish
        </button>
        <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => void save('draft')}>
          Save draft
        </button>
      </div>
    </form>
  );
}
