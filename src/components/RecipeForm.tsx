import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { withBase } from '../lib/base-path';
import { decodePhotoInBrowser } from '../lib/browser-photo-decoder';
import type { PhotoDecoder } from '../lib/hero-photo';
import { insertAtCursor } from '../lib/insert-at-cursor';
import { parseRecipeForm, type RecipeFormFields } from '../lib/recipe-form';
import { recipeLink } from '../lib/recipe-links';
import type { CategoryDefinition, Recipe } from '../lib/recipe-source';
import type { CroppedPhoto, NewPhoto, NewRecipe, SaveResult } from '../lib/recipe-store';
import PhotoField, { usePickedPhoto } from './PhotoField';
import RecipeLinkPicker, { type LoadRecipes } from './RecipeLinkPicker';
import './RecipeForm.css';

export type FormCategory = Pick<CategoryDefinition, 'slug' | 'name'>;

export interface SaveAction {
  label: string;
  status: NewRecipe['status'];
}

interface Props {
  categories: FormCategory[];
  initial: RecipeFormFields;
  // The first is what Enter does.
  actions: [SaveAction, SaveAction];
  save: (recipe: NewRecipe, photo?: NewPhoto | CroppedPhoto | null) => Promise<SaveResult>;
  // The Recipes a Recipe Link can be made to.
  loadLinkable: LoadRecipes;
  // The Recipe being edited, whose photo can be replaced or removed.
  editing?: Recipe;
  // Its photo's original, for adjusting the crop.
  loadOriginal?: (originalPath: string) => Promise<Blob>;
  decodePhoto?: PhotoDecoder;
  loggedIn: boolean | null;
  // Stands in for an untouched form when nobody is logged in.
  loggedOut: ReactNode;
  navigate?: (url: string) => void;
}

type TextField = Exclude<keyof RecipeFormFields, 'categories'>;
// The multi-line ones, which have tools below them.
type LineField = 'ingredients' | 'steps' | 'notes';

// Replaces the history entry, so Back from the Recipe does not return to a spent form.
const openPage = (url: string) => window.location.replace(url);

// The form behind both adding and editing a Recipe.
export default function RecipeForm({ categories, initial, actions, save, loadLinkable, loggedIn, loggedOut,
  editing, loadOriginal, decodePhoto = decodePhotoInBrowser, navigate = openPage,
}: Props) {
  const [untouched] = useState(initial);
  const [fields, setFields] = useState(untouched);
  const [problems, setProblems] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const picked = usePickedPhoto(decodePhoto);
  const busy = pending || picked.preparing;
  const [linking, setLinking] = useState<LineField | null>(null);

  const bind = (name: TextField) => ({
    id: name,
    name,
    className: 'input',
    value: fields[name],
    onChange: (event: { target: { value: string } }) => setFields((f) => ({ ...f, [name]: event.target.value })),
  });

  function insert(field: HTMLTextAreaElement, text: string) {
    const value = insertAtCursor(field, text);
    setFields((f) => ({ ...f, [field.name]: value }));
  }

  const fieldOf = (element: HTMLElement, name: LineField) =>
    element.closest('form')!.elements.namedItem(name) as HTMLTextAreaElement;

  function tools(name: LineField, label: string, { degrees = false } = {}) {
    const open = linking === name;
    const toggleId = `link-${name}`;
    const close = () => {
      setLinking(null);
      document.getElementById(toggleId)?.focus();
    };
    return (
      <div className="recipe-form-tools">
        {degrees && (
          <button type="button" className="chip chip-lg" aria-label={`Insert °C in ${label}`}
            onClick={(event) => insert(fieldOf(event.currentTarget, name), '°C')}>
            °C
          </button>
        )}
        <button type="button" id={toggleId} className="chip chip-lg" aria-label={`Link Recipe in ${label}`}
          aria-expanded={open} onClick={() => (open ? close() : setLinking(name))}>
          Link Recipe
        </button>
        {open && (
          <RecipeLinkPicker label={label} load={loadLinkable} onClose={close}
            onPick={(recipe) => {
              insert(document.getElementById(name) as HTMLTextAreaElement, recipeLink(recipe.title, recipe.slug));
              setLinking(null);
            }} />
        )}
      </div>
    );
  }

  function toggleCategory(slug: string) {
    setFields((f) => ({
      ...f,
      categories: f.categories.includes(slug) ? f.categories.filter((c) => c !== slug) : [...f.categories, slug],
    }));
  }

  async function submit(status: NewRecipe['status']) {
    // Enter gets past a disabled button.
    if (busy) return;
    const parsed = parseRecipeForm(fields, status);
    if (!parsed.ok) {
      setProblems(parsed.problems);
      return;
    }
    setProblems([]);
    setPending(true);
    const result = await picked.change()
      .then((photo) => save(parsed.recipe, photo))
      .catch(() => ({ ok: false }) as const);
    if (!result.ok) {
      setPending(false);
      const kept = picked.framing ? 'text and photo are' : 'text is';
      setProblems([`Could not save. Your ${kept} still here: check your connection and try again.`]);
      return;
    }
    // Still pending, so a second tap cannot save twice while the page loads.
    navigate(withBase(`/recipes/${result.slug}/`));
  }

  const [primary, secondary] = actions;

  function handleSubmit(event: SyntheticEvent) {
    event.preventDefault();
    void submit(primary.status);
  }

  // A failed save must not unmount the typed text, even if the session lapsed; hence only an untouched form is replaced.
  if (!loggedIn && fields === untouched && !picked.framing && !picked.removed && !picked.preparing) return loggedIn === null ? null : loggedOut;

  return (
    <form className="recipe-form" method="post" noValidate onSubmit={handleSubmit}>
      <div>
        <label className="label" htmlFor="title">Title <span className="req">*</span></label>
        <input {...bind('title')} />
      </div>
      <div>
        <label className="label" htmlFor="ingredients">Ingredients <span className="req">*</span></label>
        <p className="hint">One per line. End a line with “:” to make it a sub-heading.</p>
        <textarea {...bind('ingredients')} rows={8} />
        {tools('ingredients', 'Ingredients')}
      </div>
      <div>
        <label className="label" htmlFor="steps">Steps <span className="req">*</span></label>
        <p className="hint">One per line. End a line with “:” to make it a sub-heading.</p>
        <textarea {...bind('steps')} rows={8} />
        {tools('steps', 'Steps', { degrees: true })}
      </div>
      <fieldset className="recipe-form-categories">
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
      <div className="recipe-form-numbers">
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
        {tools('notes', 'Notes', { degrees: true })}
      </div>
      <PhotoField picked={picked} recipe={editing} loadOriginal={loadOriginal} />
      {problems.length > 0 && (
        <div className="err" role="alert">
          {problems.map((problem) => <p key={problem}>{problem}</p>)}
        </div>
      )}
      <div className="recipe-form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {primary.label}
        </button>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void submit(secondary.status)}>
          {secondary.label}
        </button>
      </div>
    </form>
  );
}
