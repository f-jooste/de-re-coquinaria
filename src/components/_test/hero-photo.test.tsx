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
    expect(store.recipes[0].heroCrop).toMatchObject({ y: 0, height: 1 });
  });

  it('is optional', async () => {
    const store = await adminStore();
    const navigate = await renderAdd(store);

    click('Publish');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].heroPath).toBeNull();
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

describe('editing a Recipe', () => {
  it('can add a photo to a Recipe that has none', async () => {
    const store = await adminStore();
    store.recipes.push(makeRecipe({ slug: 'soup', title: 'Soup' }));
    const navigate = await renderEdit(store);
    pick('dish');
    await preview();

    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].heroPath).not.toBeNull();
    expect(store.files.size).toBe(3);
  });

  it('keeps the photo of a Recipe that has one', async () => {
    const store = await adminStore();
    const hero = { heroPath: 'kept', heroOriginalPath: 'kept.jpg', heroCrop: { x: 0, y: 0, width: 1, height: 1 } };
    store.recipes.push(makeRecipe({ slug: 'soup', title: 'Soup', ...hero }));
    const navigate = await renderEdit(store);
    // Replacing it is not offered yet.
    expect(screen.queryByLabelText(/^Photo/)).toBeNull();

    type(/^Notes/, 'Changed.');
    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0]).toMatchObject({ ...hero, notes: 'Changed.' });
  });
});

describe('showing a Hero Photo', () => {
  const hero = { heroPath: 'abc', heroOriginalPath: 'def.jpg', heroCrop: { x: 0, y: 0, width: 1, height: 1 } };
  const soup = makeRecipe({ slug: 'soup', title: 'Soup', ...hero });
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

    fireEvent.error(photo());

    expect(container.querySelector('img')!.hasAttribute('data-failed')).toBe(true);
    expect(container.querySelector('.photo-tile')?.textContent).toBe('S');
  });

  it('appears at once in Live View, over a page built without it', async () => {
    const store = await adminStore();
    store.recipes.push(soup);

    render(<LiveRecipe recipe={{ ...soup, heroPath: null }} store={store} />);

    await waitFor(() => expect(photo().getAttribute('src')).toContain(address(1200)));
  });
});
