import { Fragment } from 'react';
import { SUPABASE_URL } from '../lib/supabase-client';
import { croppedFile, PHOTO_BUCKET, SMALL_PHOTO_WIDTH, type PhotoWidth } from '../lib/photo-files';
import { placeholderTile } from '../lib/placeholder-tile';
import type { Recipe } from '../lib/recipe-source';
import './PhotoTile.css';

interface Props {
  recipe: Recipe;
  width: PhotoWidth;
  className: string;
}

// A Recipe's 4:3 picture: the Hero Photo laid over the letter tile, which shows if there is none or it fails.
export default function PhotoTile({ recipe, width, className }: Props) {
  const tile = placeholderTile(recipe.title);
  const src = recipe.hero && `${SUPABASE_URL}/storage/v1/object/public/${PHOTO_BUCKET}/${croppedFile(recipe.hero.path, width)}`;

  return (
    <div className={`photo-tile ${className}`} style={{ background: tile.bg, color: tile.fg }}>
      <span aria-hidden={src ? true : undefined}>{tile.initial}</span>
      {/* Keyed, so a changed photo does not inherit the last one's failure. */}
      {src && (
        <Fragment key={src}>
          <img src={src} alt={recipe.title} loading={width === SMALL_PHOTO_WIDTH ? 'lazy' : undefined} />
          {/* Named in place of a failed photo, which HIDE_FAILED_PHOTOS may do before React wakes. */}
          <span className="photo-tile-name" role="img" aria-label={recipe.title} hidden suppressHydrationWarning />
        </Fragment>
      )}
    </div>
  );
}
