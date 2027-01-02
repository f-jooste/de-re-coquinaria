// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddRecipeForm from '../AddRecipeForm';
import EditRecipeForm from '../EditRecipeForm';
import LiveRecipe from '../LiveRecipe';
import RecipeCard from '../RecipeCard';
import RecipeView from '../RecipeView';
import { HIDE_FAILED_PHOTOS } from '../../lib/hide-failed-photos';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import { fakePhotoDecoder } from '../../lib/testing/fake-photo-decoder';
import { makeRecipe } from '../../lib/testing/recipe-fixture';

afterEach(cleanup);

const account = { email: 'admin@example.test', password: 'correct horse' };
const categories = [{ slug: 'dinner', name: 'Dinner' }];

async function adminStore() {
  const store = new InMemoryRecipeStore([account]);
  await store.logIn(account.email, account.password);
  return store;
}

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const pick = (content: string) =>
  fireEvent.change(screen.getByLabelText(/^Photo/), {
    target: { files: [new File([content], 'dish.heic', { type: 'image/heic' })] },
  });
const preview = () => screen.findByRole('img', { name: 'Preview of the cropped photo' });
const stored = (store: InMemoryRecipeStore) => Promise.all([...store.files.values()].map((file) => file.text()));

async function renderAdd(store: InMemoryRecipeStore) {
  const navigate = vi.fn();
  render(<AddRecipeForm store={store} categories={categories} navigate={navigate} decodePhoto={fakePhotoDecoder} />);
  await screen.findByRole('button', { name: 'Publish' });
  type(/^Title/, 'Soup');
  type(/^Ingredients/, 'water');
  type(/^Steps/, 'Boil.');
  click('Dinner');
  return navigate;
}

async function renderEdit(store: InMemoryRecipeStore) {
  const navigate = vi.fn();
  render(
    <EditRecipeForm store={store} categories={categories} navigate={navigate} decodePhoto={fakePhotoDecoder} search="?slug=soup" />,
  );
  await screen.findByLabelText(/^Title/);
  return navigate;
}

describe('adding a Hero Photo', () => {
  it('takes a photo from the camera or library and previews its crop, uploading nothing yet', async () => {
    const store = await adminStore();
    await renderAdd(store);
    const input = screen.getByLabelText(/^Photo/) as HTMLInputElement;
    expect(input.accept).toBe('image/*');
    // Which would force the camera.
    expect(input.hasAttribute('capture')).toBe(false);

    pick('dish');

    expect((await preview()).getAttribute('src')).toMatch(/^blob:/);
    expect(store.files.size).toBe(0);
  });

  it.each(['Publish', 'Save draft'])('stores the centre crop at both sizes and the full frame on "%s"', async (button) => {
    const store = await adminStore();
    const navigate = await renderAdd(store);
    pick('dish');
    await preview();

    click(button);

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(await stored(store)).toEqual([
      'dish at 1200 from x=0.167',
      'dish at 400 from x=0.167',
      'dish at 2400 from x=0.000',
    ]);
    expect(store.recipes[0].hero?.crop).toMatchObject({ y: 0, height: 1 });
  });

  it('is optional', async () => {
    const store = await adminStore();
    const navigate = await renderAdd(store);

    click('Publish');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].hero).toBeNull();
  });

  it('cannot save while the photo is still being prepared', async () => {
    const store = await adminStore();
    await renderAdd(store);

    pick('dish');

    for (const name of ['Publish', 'Save draft']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    fireEvent.submit(screen.getByLabelText(/^Title/).closest('form')!);
    expect(store.recipes).toEqual([]);
    await preview();
    expect((screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('says so when a file cannot be read as a photo, and takes another', async () => {
    const store = await adminStore();
    await renderAdd(store);
    pick('dish');
    await preview();

    pick('not a photo');

    expect((await screen.findByRole('alert')).textContent).toContain('could not be read as a photo');
    expect(screen.queryByRole('img')).toBeNull();

    pick('dish');
    await preview();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['a picked photo', async () => void (await preview())],
    ['an unreadable file', async () => void (await screen.findByRole('alert'))],
  ])('can discard %s before saving', async (kind, settled) => {
    const store = await adminStore();
    const navigate = await renderAdd(store);
    pick(kind === 'a picked photo' ? 'dish' : 'not a photo');
    await settled();

    click('Discard photo');

    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Discard photo' })).toBeNull();
    expect((screen.getByLabelText(/^Photo/) as HTMLInputElement).value).toBe('');
    click('Publish');
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].hero).toBeNull();
    expect(store.files.size).toBe(0);
  });

  it('keeps the text and photo when the save fails, and can retry', async () => {
    const store = await adminStore();
    const save = store.save.bind(store);
    store.save = async () => ({ ok: false });
    const navigate = await renderAdd(store);
    pick('dish');
    await preview();

    click('Publish');

    expect((await screen.findByRole('alert')).textContent).toContain('text and photo are still here');
    await preview();
    expect((screen.getByLabelText(/^Title/) as HTMLInputElement).value).toBe('Soup');

    store.save = save;
    click('Publish');
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.files.size).toBe(3);
  });

  it('keeps a picked photo on screen if the session lapses', async () => {
    const store = await adminStore();
    render(<AddRecipeForm store={store} categories={categories} decodePhoto={fakePhotoDecoder} />);
    await screen.findByLabelText(/^Photo/);
    pick('dish');
    await preview();

    await store.logOut();

    await preview();
  });
});

// The frame is 400 by 300 on screen; happy-dom does no layout.
function frame() {
  const element = screen.getByRole('group', { name: /^Crop/ });
  element.getBoundingClientRect = () => new DOMRect(0, 0, 400, 300);
  return element;
}

const pointer = (kind: 'pointerDown' | 'pointerMove' | 'pointerUp', pointerId: number, clientX: number, clientY: number) =>
  fireEvent[kind](frame(), { pointerId, clientX, clientY });

const zoomSlider = () => screen.getByRole('slider', { name: 'Zoom' }) as HTMLInputElement;

describe('cropping a picked photo', () => {
  // The photo is 4000 by 2000, so the centre crop is x 1/6 to 5/6 at full height.
  async function cropped(act: () => void) {
    const store = await adminStore();
    const navigate = await renderAdd(store);
    pick('dish');
    await preview();
    act();
    click('Publish');
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    return { crop: store.recipes[0].hero!.crop, files: await stored(store) };
  }

  const expectCrop = (crop: object, x: number, y: number, width: number, height: number) => {
    for (const [key, value] of Object.entries({ x, y, width, height })) {
      expect(crop[key as keyof typeof crop]).toBeCloseTo(value);
    }
  };

  it('follows a drag, and saves what the frame then shows', async () => {
    const { crop, files } = await cropped(() => {
      pointer('pointerDown', 1, 200, 150);
      pointer('pointerMove', 1, 240, 150);
      pointer('pointerUp', 1, 240, 150);
      // A pointer that is not down moves nothing.
      pointer('pointerMove', 1, 0, 0);
    });

    expectCrop(crop, 0.1, 0, 2 / 3, 1);
    expect(files.slice(0, 2)).toEqual(['dish at 1200 from x=0.100', 'dish at 400 from x=0.100']);
  });

  it('zooms about two fingers as they spread', async () => {
    const { crop } = await cropped(() => {
      pointer('pointerDown', 1, 150, 150);
      pointer('pointerDown', 2, 250, 150);
      pointer('pointerMove', 1, 100, 150);
      pointer('pointerMove', 2, 300, 150);
    });

    expectCrop(crop, 1 / 3, 0.25, 1 / 3, 0.5);
  });

  it('zooms with the mouse wheel, without scrolling the page', async () => {
    const { crop } = await cropped(() => {
      const wheel = new WheelEvent('wheel', { deltaY: -100, cancelable: true, bubbles: true });
      // happy-dom's WheelEvent has no pointer position.
      Object.defineProperties(wheel, { clientX: { value: 200 }, clientY: { value: 150 } });
      expect(fireEvent(frame(), wheel)).toBe(false);
    });

    expect(crop.width).toBeLessThan(2 / 3);
    expect(crop.x + crop.width / 2).toBeCloseTo(0.5);
  });

  it('zooms and moves from the keyboard', async () => {
    const { crop } = await cropped(() => {
      fireEvent.keyDown(frame(), { key: '+' });
      fireEvent.keyDown(frame(), { key: 'ArrowRight' });
      fireEvent.keyDown(frame(), { key: 'ArrowDown' });
    });

    expect(crop.width).toBeCloseTo(2 / 3 / 1.1);
    expect(crop.x).toBeGreaterThan(0.5 - crop.width / 2);
    expect(crop.y).toBeGreaterThan(0.5 - crop.height / 2);
  });

  it('zooms with the slider, and shows the frame as the crop', async () => {
    const { crop } = await cropped(() => {
      fireEvent.change(zoomSlider(), { target: { value: '2' } });
      const { style } = screen.getByRole('img', { name: 'Preview of the cropped photo' });
      expect(parseFloat(style.width)).toBeCloseTo(300);
      expect(parseFloat(style.left)).toBeCloseTo(-100);
      expect(parseFloat(style.top)).toBeCloseTo(-50);
    });

    expectCrop(crop, 1 / 3, 0.25, 1 / 3, 0.5);
  });

  it('cannot leave an empty edge in the frame', async () => {
    const { crop } = await cropped(() => {
      pointer('pointerDown', 1, 0, 0);
      pointer('pointerMove', 1, 9000, 9000);
      fireEvent.change(zoomSlider(), { target: { value: '0.2' } });
    });

    expectCrop(crop, 0, 0, 2 / 3, 1);
  });
});

describe('rotating a picked photo', () => {
  it('turns the whole photo and centres the crop again when it was not cropped', async () => {
    const store = await adminStore();
    const navigate = await renderAdd(store);
    pick('dish');
    const image = await preview();

    click('Rotate');

    expect(image.style.transform).toBe('rotate(90deg)');
    expect(store.files.size).toBe(0);
    click('Publish');
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    // Now 2000 by 4000, so the crop is full width and three eighths of the height.
    expect(store.recipes[0].hero!.crop).toEqual({ x: 0, y: 0.3125, width: 1, height: 0.375, rotation: 90 });
    expect(await stored(store)).toEqual([
      'dish at 1200 from x=0.000 turned 90',
      'dish at 400 from x=0.000 turned 90',
      'dish at 2400 from x=0.000',
    ]);
  });

  it('keeps the middle of a cropped photo, widening the frame', async () => {
    const store = await adminStore();
    const navigate = await renderAdd(store);
    pick('dish');
    await preview();
    // The middle 1333 by 1000 of the photo.
    fireEvent.change(zoomSlider(), { target: { value: '2' } });

    click('Rotate');
    click('Publish');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    // 1778 by 1333 of the turned photo's 2000 by 4000.
    const { crop } = store.recipes[0].hero!;
    expect(crop.rotation).toBe(90);
    expect(crop.width).toBeCloseTo(8 / 9);
    expect(crop.height).toBeCloseTo(1 / 3);
    expect(crop.x + crop.width / 2).toBeCloseTo(0.5);
    expect(crop.y + crop.height / 2).toBeCloseTo(0.5);
  });

  it('can still be dragged and zoomed once turned', async () => {
    const store = await adminStore();
    const navigate = await renderAdd(store);
    pick('dish');
    await preview();

    click('Rotate');
    fireEvent.change(zoomSlider(), { target: { value: '2' } });
    pointer('pointerDown', 1, 200, 150);
    pointer('pointerMove', 1, 240, 150);
    click('Publish');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const { crop } = store.recipes[0].hero!;
    expect(crop).toMatchObject({ rotation: 90, width: 0.5, height: 0.1875 });
    expect(crop.x).toBeCloseTo(0.2);
  });
});

describe('editing a Recipe', () => {
  it('can add a photo to a Recipe that has none', async () => {
    const store = await adminStore();
    store.recipes.push(makeRecipe({ slug: 'soup', title: 'Soup' }));
    const navigate = await renderEdit(store);
    pick('dish');
    await preview();

    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].hero).not.toBeNull();
    expect(store.files.size).toBe(3);
  });

  it('can discard a photo picked for a Recipe that has none', async () => {
    const store = await adminStore();
    store.recipes.push(makeRecipe({ slug: 'soup', title: 'Soup' }));
    const navigate = await renderEdit(store);
    pick('dish');
    await preview();

    click('Discard photo');
    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].hero).toBeNull();
    expect(store.files.size).toBe(0);
  });
});

describe('changing a Recipe\'s Hero Photo', () => {
  async function renderWithPhoto() {
    const store = await adminStore();
    store.recipes.push(makeRecipe({ slug: 'soup', title: 'Soup' }));
    await store.update('soup', { ...store.recipes[0], categories: ['dinner'] }, {
      large: new Blob(['old large']), small: new Blob(['old small']), original: new Blob(['old original']),
      crop: { x: 0, y: 0, width: 1, height: 1 },
    });
    const old = store.recipes[0];
    const navigate = await renderEdit(store);
    return { store, old, navigate };
  }

  const current = () => screen.queryByRole('img', { name: 'Soup' });
  const save = async (navigate: ReturnType<typeof vi.fn>) => {
    click('Save');
    await waitFor(() => expect(navigate).toHaveBeenCalled());
  };
  const OLD = ['old large', 'old small', 'old original'];

  it('shows the current one, and keeps it through a save that leaves it alone', async () => {
    const { store, old, navigate } = await renderWithPhoto();
    expect(current()!.getAttribute('src')).toContain(`${old.hero!.path}-400.jpg`);

    type(/^Notes/, 'Changed.');
    await save(navigate);

    expect(store.recipes[0]).toMatchObject({ hero: old.hero, notes: 'Changed.' });
    expect(await stored(store)).toEqual(OLD);
  });

  it('replaces it only on save', async () => {
    const { store, old, navigate } = await renderWithPhoto();

    pick('new');
    await preview();
    expect(current()).toBeNull();
    expect(await stored(store)).toEqual(OLD);
    await save(navigate);

    expect(store.recipes[0].hero?.path).not.toBe(old.hero!.path);
    expect((await stored(store)).map((file) => file.split(' ')[0])).toEqual(['new', 'new', 'new']);
  });

  it('removes it only on save', async () => {
    const { store, navigate } = await renderWithPhoto();

    click('Remove photo');
    expect(current()).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('removed when you save');
    expect(await stored(store)).toEqual(OLD);
    await save(navigate);

    expect(store.recipes[0]).toMatchObject({ hero: null });
    expect(store.files.size).toBe(0);
  });

  it.each([
    ['a removal', () => click('Remove photo')],
    ['a replacement', () => pick('new')],
    ['an unreadable file', () => pick('not a photo')],
  ])('can go back on %s before saving', async (_, change) => {
    const { store, old, navigate } = await renderWithPhoto();
    change();

    fireEvent.click(await screen.findByRole('button', { name: 'Keep the current photo' }));

    expect(current()).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByLabelText(/^Photo/) as HTMLInputElement).value).toBe('');
    await save(navigate);
    expect(store.recipes[0].hero?.path).toBe(old.hero!.path);
  });

  it('can remove it after picking a replacement', async () => {
    const { store, navigate } = await renderWithPhoto();
    pick('new');
    await preview();

    click('Remove photo');
    await save(navigate);

    expect(store.recipes[0].hero).toBeNull();
    expect(store.files.size).toBe(0);
  });

  it('keeps a removal in the form when the save fails', async () => {
    const { store, old, navigate } = await renderWithPhoto();
    const update = store.update.bind(store);
    store.update = async () => ({ ok: false });
    click('Remove photo');

    click('Save');

    await screen.findByRole('alert');
    expect(current()).toBeNull();
    expect(store.recipes[0].hero?.path).toBe(old.hero!.path);
    store.update = update;
    await save(navigate);
    expect(store.recipes[0].hero).toBeNull();
  });

  it('keeps a removal on screen if the session lapses', async () => {
    const { store } = await renderWithPhoto();
    click('Remove photo');

    await store.logOut();

    await screen.findByRole('button', { name: 'Keep the current photo' });
  });
});

describe('adjusting a crop', () => {
  const last = { x: 0, y: 0.25, width: 1 / 3, height: 0.5 };

  async function renderWithPhoto() {
    const store = await adminStore();
    const jpeg = (text: string) => new Blob([text], { type: 'image/jpeg' });
    await store.save({ ...makeRecipe({ title: 'Soup' }), categories: ['dinner'] }, { large: jpeg('old large'), small: jpeg('old small'), original: jpeg('dish'), crop: last });
    const before = { ...store.recipes[0] };
    const navigate = await renderEdit(store);
    return { store, before, navigate };
  }

  const opened = () => screen.findByRole('img', { name: 'Preview of the cropped photo' });

  it('opens the original with the last crop in place', async () => {
    await renderWithPhoto();

    click('Adjust crop');

    const { style } = await opened();
    expect(parseFloat(style.width)).toBeCloseTo(300);
    expect(parseFloat(style.left)).toBeCloseTo(0);
    expect(parseFloat(style.top)).toBeCloseTo(-50);
  });

  it('applies on Save: new crops, the same original, the old crops deleted', async () => {
    const { store, before, navigate } = await renderWithPhoto();
    click('Adjust crop');
    await opened();
    fireEvent.keyDown(frame(), { key: 'ArrowRight' });
    expect(store.recipes[0]).toEqual(before);

    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const after = store.recipes[0];
    expect(after.hero!.crop.x).toBeGreaterThan(0);
    expect(after.hero!.originalPath).toBe(before.hero!.originalPath);
    expect(after.hero!.path).not.toBe(before.hero!.path);
    expect([...store.files.keys()].filter((name) => name.includes(before.hero!.path!))).toEqual([]);
    expect(await stored(store)).toEqual(['dish', 'dish at 1200 from x=0.017', 'dish at 400 from x=0.017']);
  });

  it.each([
    ['the crop is left as it was', () => {}],
    ['the adjustment is cancelled', () => {
      fireEvent.keyDown(frame(), { key: 'ArrowRight' });
      click('Keep the current photo');
      expect(screen.queryByRole('img', { name: 'Preview of the cropped photo' })).toBeNull();
    }],
  ])('keeps the earlier photo when %s', async (_case, act) => {
    const { store, before, navigate } = await renderWithPhoto();
    click('Adjust crop');
    await opened();
    act();

    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0]).toMatchObject({ hero: { path: before.hero!.path, crop: last } });
  });

  it('can be rotated, and opens turned the next time', async () => {
    const { store, before, navigate } = await renderWithPhoto();
    click('Adjust crop');
    await opened();
    click('Rotate');
    expect(store.recipes[0]).toEqual(before);
    click('Save');
    await waitFor(() => expect(navigate).toHaveBeenCalled());

    // The last crop's middle is a sixth in from the left, halfway down: now halfway across, a sixth down.
    const { crop, originalPath } = store.recipes[0].hero!;
    expect(originalPath).toBe(before.hero!.originalPath);
    expect(crop.rotation).toBe(90);
    expect(crop.x).toBeCloseTo(1 / 18);
    expect(crop.y).toBeCloseTo(0);
    expect(crop.width).toBeCloseTo(8 / 9);
    expect(crop.height).toBeCloseTo(1 / 3);
    expect(await stored(store)).toEqual(['dish', 'dish at 1200 from x=0.056 turned 90', 'dish at 400 from x=0.056 turned 90']);

    cleanup();
    await renderEdit(store);
    click('Adjust crop');
    expect((await opened()).style.transform).toBe('rotate(90deg)');
  });

  it('counts a rotation as a change even when the frame lands in the same place', async () => {
    const store = await adminStore();
    const photo = { large: new Blob(['old large']), small: new Blob(['old small']), original: new Blob(['dish']) };
    await store.save({ ...makeRecipe({ title: 'Soup' }), categories: ['dinner'] }, { ...photo, crop: { x: 1 / 6, y: 0, width: 2 / 3, height: 1 } });
    const navigate = await renderEdit(store);
    click('Adjust crop');
    await opened();

    click('Rotate');
    click('Rotate');
    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].hero!.crop.rotation).toBe(180);
  });

  it('is back where it was after four rotations', async () => {
    const { store, before, navigate } = await renderWithPhoto();
    click('Adjust crop');
    await opened();

    for (let taps = 0; taps < 4; taps++) click('Rotate');
    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].hero).toEqual(before.hero);
  });

  it('says so when the original cannot be loaded, keeps the photo, and can try again', async () => {
    const { store, before, navigate } = await renderWithPhoto();
    const load = store.getOriginalPhoto.bind(store);
    store.getOriginalPhoto = async () => Promise.reject(new Error('offline'));

    click('Adjust crop');

    expect((await screen.findByRole('alert')).textContent).toContain('current photo is kept');
    store.getOriginalPhoto = load;
    click('Adjust crop');
    await opened();
    expect(screen.queryByRole('alert')).toBeNull();
    click('Keep the current photo');
    click('Save');
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].hero?.path).toBe(before.hero!.path);
  });
});

describe('showing a Hero Photo', () => {
  const hero = { path: 'abc', originalPath: 'def.jpg', crop: { x: 0, y: 0, width: 1, height: 1 } };
  const soup = makeRecipe({ slug: 'soup', title: 'Soup', hero });
  const address = (width: number) => `/storage/v1/object/public/recipe-photos/abc-${width}.jpg`;
  const photo = () => screen.getByRole('img', { name: 'Soup' });

  it('shows the large size on the Recipe page and the small size on a card', () => {
    render(<RecipeView recipe={soup} />);
    expect(photo().getAttribute('src')).toContain(address(1200));
    cleanup();

    render(<RecipeCard recipe={soup} />);
    expect(photo().getAttribute('src')).toContain(address(400));
  });

  it.each([
    ['the Recipe page', RecipeView],
    ['a card', RecipeCard],
  ])('shows only the letter tile on %s without one', (_where, View) => {
    const { container } = render(<View recipe={makeRecipe({ title: 'Soup' })} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('.photo-tile')?.textContent).toBe('S');
  });

  // The script every page carries, so it covers built pages that run no React.
  it('hides a photo that fails to load, leaving the letter tile', () => {
    new Function(HIDE_FAILED_PHOTOS)();
    const { container } = render(<RecipeCard recipe={soup} />);

    const img = photo();
    fireEvent.error(img);

    expect(img.hasAttribute('data-failed')).toBe(true);
    // The picture that is left still goes by the Recipe's title.
    expect(screen.getAllByRole('img', { name: 'Soup' }).filter((named) => named !== img)).toHaveLength(1);
    expect(container.querySelector('.photo-tile')?.textContent).toBe('S');
  });

  it('appears at once in Live View, over a page built without it', async () => {
    const store = await adminStore();
    store.recipes.push(soup);

    render(<LiveRecipe recipe={{ ...soup, hero: null }} store={store} />);

    await waitFor(() => expect(photo().getAttribute('src')).toContain(address(1200)));
  });
});
