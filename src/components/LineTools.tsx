import { useRef } from 'react';
import { recipeLink } from '../lib/recipe-links';
import RecipeLinkPicker, { type LoadRecipes } from './RecipeLinkPicker';

interface Props {
  // The name of the textarea in the same form that these write in.
  field: string;
  label: string;
  degrees?: boolean;
  // Whether the Recipe Link picker is showing.
  linking: boolean;
  onLinking: (linking: boolean) => void;
  loadLinkable: LoadRecipes;
  onInsert: (field: HTMLTextAreaElement, text: string) => void;
}

// The buttons below a multi-line field.
export default function LineTools({ field, label, degrees = false, linking, onLinking, loadLinkable, onInsert }: Props) {
  const tools = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  const insert = (text: string) =>
    onInsert(tools.current!.closest('form')!.elements.namedItem(field) as HTMLTextAreaElement, text);

  function close() {
    onLinking(false);
    toggle.current?.focus();
  }

  return (
    <div ref={tools} className="recipe-form-tools">
      {degrees && (
        <button type="button" className="chip chip-lg" aria-label={`Insert °C in ${label}`} onClick={() => insert('°C')}>
          °C
        </button>
      )}
      <button type="button" ref={toggle} className="chip chip-lg" aria-label={`Link Recipe in ${label}`}
        aria-expanded={linking} onClick={() => (linking ? close() : onLinking(true))}>
        Link Recipe
      </button>
      {linking && (
        <RecipeLinkPicker label={label} load={loadLinkable} onClose={close}
          onPick={(recipe) => {
            insert(recipeLink(recipe.title, recipe.slug));
            onLinking(false);
          }} />
      )}
    </div>
  );
}
