import { useState } from 'react';
import RecipeCard from './RecipeCard';
import { distinctTags } from '../lib/tags';
import type { Recipe } from '../lib/recipe-source';
import './TagFilter.css';

interface Props {
  recipes: Recipe[];
}

// A Category's Recipes, narrowed by one Tag at a time.
export default function TagFilter({ recipes }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const tags = distinctTags(recipes);
  const shown = selected === null ? recipes : recipes.filter((recipe) => recipe.tags.some((tag) => tag.slug === selected));

  const chip = (slug: string | null, name: string) => (
    <button key={slug} type="button" className={`chip chip-lg${slug === selected ? ' chip-on' : ''}`}
      aria-pressed={slug === selected} onClick={() => setSelected(slug)}>
      {name}
    </button>
  );

  return (
    <>
      {tags.length > 0 && (
        <div className="tag-filter" role="group" aria-label="Filter by tag">
          {chip(null, 'All')}
          {tags.map((tag) => chip(tag.slug, tag.name))}
        </div>
      )}
      <div className="g3">
        {shown.map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} />)}
      </div>
    </>
  );
}
