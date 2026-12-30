import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { prepareHeroPhoto, type PhotoDecoder } from '../lib/hero-photo';
import type { NewPhoto } from '../lib/recipe-store';

// The Hero Photo picked in a form: prepared here, stored only when the Recipe is saved.
export function usePickedPhoto(decode: PhotoDecoder) {
  const [photo, setPhoto] = useState<NewPhoto>();
  const [preparing, setPreparing] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  // A slow earlier file must not overwrite a later one.
  const latest = useRef(0);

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

  return { photo, preparing, unreadable, pick };
}

export default function PhotoField({ picked }: { picked: ReturnType<typeof usePickedPhoto> }) {
  const { photo, preparing, unreadable, pick } = picked;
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
      <input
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
    </div>
  );
}
