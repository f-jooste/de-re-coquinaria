import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { centreCrop, rotationOf, turnCrop, type CropRect } from '../lib/photo-crop';
import { SMALL_PHOTO_WIDTH } from '../lib/photo-files';
import { readPickedPhoto, renderCrop, type PhotoDecoder } from '../lib/hero-photo';
import type { Recipe } from '../lib/recipe-source';
import type { CroppedPhoto, NewPhoto } from '../lib/recipe-store';
import CropFrame from './CropFrame';
import PhotoTile from './PhotoTile';

// A photo in the crop tool.
interface Framing {
  // What the stored crops are drawn from, and what the frame shows.
  source: Blob;
  shown: Blob;
  width: number;
  height: number;
  crop: CropRect;
  // The crop as it was before the last run of turns. Each turn starts from it, so that four undo themselves.
  turned?: { from: CropRect; quarters: number };
  // A newly picked photo has an original to store; an adjusted one has the crop it started from.
  original?: Blob;
  from?: CropRect;
}

const sameCrop = (a: CropRect, b: CropRect) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  && rotationOf(a) === rotationOf(b);

// The Hero Photo change made in a form: framed here, and nothing is stored until the Recipe is saved.
export function usePickedPhoto(decode: PhotoDecoder) {
  const [framing, setFraming] = useState<Framing>();
  const [preparing, setPreparing] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [unloaded, setUnloaded] = useState(false);
  const [removed, setRemoved] = useState(false);
  // A slow earlier file must not overwrite a later one.
  const latest = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  async function pick(file: File | undefined) {
    const mine = ++latest.current;
    setFraming(undefined);
    setUnreadable(false);
    setUnloaded(false);
    setPreparing(file !== undefined);
    if (!file) return;
    try {
      const { width, height, original } = await readPickedPhoto(decode, file);
      if (mine === latest.current) {
        setFraming({ source: file, shown: original, original, width, height, crop: centreCrop(width, height) });
        setRemoved(false);
      }
    } catch {
      if (mine === latest.current) setUnreadable(true);
    }
    if (mine === latest.current) setPreparing(false);
  }

  // Opens the stored original in the crop tool, at the last crop.
  async function adjust(crop: CropRect, loadOriginal: () => Promise<Blob>) {
    const mine = ++latest.current;
    setUnloaded(false);
    setPreparing(true);
    try {
      const source = await loadOriginal();
      const photo = await decode(source);
      const { width, height } = photo;
      photo.close();
      if (mine === latest.current) setFraming({ source, shown: source, width, height, crop, from: crop });
    } catch {
      if (mine === latest.current) setUnloaded(true);
    }
    if (mine === latest.current) setPreparing(false);
  }

  const reframe = (change: (crop: CropRect) => CropRect) =>
    setFraming((f) => {
      if (!f) return f;
      const crop = change(f.crop);
      return sameCrop(crop, f.crop) ? f : { ...f, crop, turned: undefined };
    });

  const rotate = () =>
    setFraming((f) => {
      if (!f) return f;
      const from = f.turned?.from ?? f.crop;
      const quarters = (f.turned?.quarters ?? 0) + 1;
      return { ...f, turned: { from, quarters }, crop: turnCrop(f.width, f.height, from, quarters) };
    });

  // Drops the picked file or adjusted crop, leaving the Recipe's own photo to be kept or removed.
  function reset(remove: boolean) {
    if (input.current) input.current.value = '';
    void pick(undefined);
    setRemoved(remove);
  }

  // What to save: a new photo or crop as the frame now shows it, null to remove the current one, undefined to leave it.
  async function photoToSave(): Promise<NewPhoto | CroppedPhoto | null | undefined> {
    if (!framing) return removed ? null : undefined;
    const { source, crop, original, from } = framing;
    if (from && sameCrop(crop, from)) return undefined;
    const cropped = await renderCrop(decode, source, crop);
    return original ? { ...cropped, original } : cropped;
  }

  return {
    framing, preparing, unreadable, unloaded, removed, pick, adjust, reframe, rotate, input, photoToSave,
    remove: () => reset(true),
    discard: () => reset(false),
  };
}

interface Props {
  picked: ReturnType<typeof usePickedPhoto>;
  // The Recipe being edited.
  recipe?: Recipe;
  loadOriginal?: (originalPath: string) => Promise<Blob>;
}

export default function PhotoField({ picked, recipe, loadOriginal }: Props) {
  const { framing, preparing, unreadable, unloaded, removed, pick, adjust, reframe, rotate, input, remove, discard } = picked;
  const hero = recipe?.hero;
  const changed = framing !== undefined || removed || preparing || unreadable;
  const shown = framing?.shown;
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!shown) return;
    const made = URL.createObjectURL(shown);
    setUrl(made);
    return () => {
      URL.revokeObjectURL(made);
      setUrl(undefined);
    };
  }, [shown]);

  return (
    <div>
      <label className="label" htmlFor="photo">Photo</label>
      <p className="hint">Drag, zoom and rotate to choose what shows. It is uploaded when you save.</p>
      {hero && !framing && !removed && <PhotoTile recipe={recipe} width={SMALL_PHOTO_WIDTH} className="recipe-form-current" />}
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
      {unloaded && (
        <p className="err" role="alert">
          Could not load the original photo, so the current photo is kept. Check your connection and try again.
        </p>
      )}
      {framing && url && <CropFrame {...framing} src={url} onChange={reframe} onRotate={rotate} />}
      {removed && <p className="hint" role="status">The photo will be removed when you save.</p>}
      {hero && (
        <div className="recipe-form-tools">
          {!changed && loadOriginal && (
            <button type="button" className="chip chip-lg"
              onClick={() => void adjust(hero.crop, () => loadOriginal(hero.originalPath))}>
              Adjust crop
            </button>
          )}
          {!removed && <button type="button" className="chip chip-lg" onClick={remove}>Remove photo</button>}
          {changed && <button type="button" className="chip chip-lg" onClick={discard}>Keep the current photo</button>}
        </div>
      )}
      {!hero && changed && (
        <div className="recipe-form-tools">
          <button type="button" className="chip chip-lg" onClick={discard}>Discard photo</button>
        </div>
      )}
    </div>
  );
}
