import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { prepareHeroPhoto, type PhotoDecoder } from '../lib/hero-photo';
import type { Recipe } from '../lib/recipe-source';
import type { NewPhoto } from '../lib/recipe-store';
import PhotoTile from './PhotoTile';

// The Hero Photo change made in a form: a picked file is prepared here, and nothing is stored until the Recipe is saved.
export function usePickedPhoto(decode: PhotoDecoder) {
  const [photo, setPhoto] = useState<NewPhoto>();
  const [preparing, setPreparing] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [removed, setRemoved] = useState(false);
  // A slow earlier file must not overwrite a later one.
  const latest = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  async function pick(file: File | undefined) {
    const mine = ++latest.current;
    setPhoto(undefined);
    setUnreadable(false);
    setPreparing(file !== undefined);
    if (!file) return;
    try {
      const prepared = await prepareHeroPhoto(decode, file);
      if (mine === latest.current) setPhoto(prepared);
    } catch {
      if (mine === latest.current) setUnreadable(true);
    }
    if (mine === latest.current) setPreparing(false);
  }

  // Drops the picked file, leaving the Recipe's own photo to be kept or removed.
  function reset(remove: boolean) {
    if (input.current) input.current.value = '';
    void pick(undefined);
    setRemoved(remove);
  }

  // What to save: a new photo, null to remove the current one, undefined to leave it.
  const change = photo ?? (removed ? null : undefined);

  return {
    photo, preparing, unreadable, pick, input, change,
    remove: () => reset(true),
    keep: () => reset(false),
  };
}

interface Props {
  picked: ReturnType<typeof usePickedPhoto>;
  // The Recipe being edited.
  recipe?: Recipe;
}

export default function PhotoField({ picked, recipe }: Props) {
  const { photo, preparing, unreadable, pick, input, change, remove, keep } = picked;
  const current = recipe?.heroPath ? recipe : undefined;
  const changed = change !== undefined || preparing || unreadable;
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!photo) return;
    const made = URL.createObjectURL(photo.large);
    setUrl(made);
    return () => {
      URL.revokeObjectURL(made);
      setUrl(undefined);
    };
  }, [photo]);

  return (
    <div>
      <label className="label" htmlFor="photo">Photo</label>
      <p className="hint">Cropped to the middle. It is uploaded when you save.</p>
      {current && change === undefined && <PhotoTile recipe={current} width={400} className="recipe-form-current" />}
      <input
        ref={input}
        id="photo"
        type="file"
        accept="image/*"
        onChange={(event: ChangeEvent<HTMLInputElement>) => void pick(event.target.files?.[0])}
      />
      {preparing && <p className="hint" role="status">Preparing the photo…</p>}
      {unreadable && (
        <p className="err" role="alert">That file could not be read as a photo. Pick another, such as a JPEG.</p>
      )}
      {url && <img className="recipe-form-preview" src={url} alt="Preview of the cropped photo" />}
      {change === null && <p className="hint" role="status">The photo will be removed when you save.</p>}
      {current && (
        <div className="recipe-form-tools">
          {change !== null && (
            <button type="button" className="chip chip-lg" onClick={remove}>Remove photo</button>
          )}
          {changed && (
            <button type="button" className="chip chip-lg" onClick={keep}>Keep the current photo</button>
          )}
        </div>
      )}
    </div>
  );
}
