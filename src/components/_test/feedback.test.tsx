// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import FeedbackForm from '../FeedbackForm';
import HeaderAuth from '../HeaderAuth';
import { withBase } from '../../lib/base-path';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';

afterEach(cleanup);

const account = { email: 'admin@example.test', password: 'correct horse' };
const makeStore = () => new InMemoryRecipeStore([account]);

async function adminStore() {
  const store = makeStore();
  await store.logIn(account.email, account.password);
  return store;
}

const TITLE = /^Title/;
const WANTED = /^What do you want/;
const CONTEXT = /^When would you use it/;

const field = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: RegExp, value: string) => fireEvent.change(field(label), { target: { value } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send' }));

async function renderForm(store: InMemoryRecipeStore) {
  render(<FeedbackForm store={store} />);
  await screen.findByRole('button', { name: 'Send' });
}

function fillIn() {
  fireEvent.click(screen.getByRole('radio', { name: 'Feature request' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Hero Photos' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Search & browsing' }));
  type(TITLE, '  Bigger photos ');
  type(WANTED, 'Photos that fill the screen.');
  type(CONTEXT, 'Showing a Recipe to friends.');
}

describe('Feedback button in the header', () => {
  it('leads a logged-in Admin to the Feedback page, and goes on log out', async () => {
    const store = await adminStore();
    render(<HeaderAuth store={store} />);

    const link = await screen.findByRole('link', { name: 'Feedback' });
    expect(link.getAttribute('href')).toBe(withBase('/feedback/'));

    await store.logOut();
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Feedback' })).toBeNull());
  });

  it('is not shown to a Visitor', async () => {
    render(<HeaderAuth store={makeStore()} />);
    await screen.findByRole('link', { name: 'Log in' });
    expect(screen.queryByRole('link', { name: 'Feedback' })).toBeNull();
  });
});

describe('FeedbackForm', () => {
  it('offers a Visitor no form', async () => {
    render(<FeedbackForm store={makeStore()} />);
    await screen.findByRole('link', { name: 'Log in' });
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  });

  it('says that Feedback is public and carries no name', async () => {
    await renderForm(await adminStore());
    expect(screen.queryByText(/public/)?.textContent).toMatch(/your name is not/i);
  });

  it('offers every area', async () => {
    await renderForm(await adminStore());
    expect(screen.getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual([
      'Recipes', 'Hero Photos', 'Search & browsing', 'Categories & Tags', 'Log in', 'Look and feel', 'Other',
    ]);
  });

  it('sends the Feedback, then shows a Sent page leading home and to all Feedback', async () => {
    const store = await adminStore();
    await renderForm(store);

    fillIn();
    send();

    await screen.findByRole('heading', { name: 'Sent' });
    expect(store.feedback).toEqual([
      {
        type: 'feature request',
        areas: ['Hero Photos', 'Search & browsing'],
        title: 'Bigger photos',
        wanted: 'Photos that fill the screen.',
        context: 'Showing a Recipe to friends.',
      },
    ]);
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe(withBase('/'));
    const all = new URL(screen.getByRole('link', { name: 'See all feedback' }).getAttribute('href')!);
    expect(all.origin + all.pathname).toBe('https://github.com/f-jooste/de-re-coquinaria/issues');
    // Naming no state lists open and closed issues alike.
    expect(all.searchParams.get('q')).toBe('is:issue label:feedback');
  });

  it('names everything missing and sends nothing', async () => {
    const store = await adminStore();
    await renderForm(store);

    type(TITLE, '   ');
    send();

    const alert = await screen.findByRole('alert');
    expect([...alert.children].map((p) => p.textContent)).toEqual([
      'Choose Bug or Feature request.',
      'Pick at least one area.',
      'Add a title.',
      'Say what you want.',
      'Say when you would use it, or what happened.',
    ]);
    expect(store.feedback).toEqual([]);
  });

  it('asks again only for what is still missing, unticked areas included', async () => {
    const store = await adminStore();
    await renderForm(store);

    fillIn();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hero Photos' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Search & browsing' }));
    send();

    expect((await screen.findByRole('alert')).textContent).toBe('Pick at least one area.');
    expect(store.feedback).toEqual([]);
  });

  it('keeps text that is too long, and says which to shorten', async () => {
    const store = await adminStore();
    await renderForm(store);

    fillIn();
    type(TITLE, 'x'.repeat(257));
    type(WANTED, 'y'.repeat(10001));
    type(CONTEXT, 'z'.repeat(10001));
    send();

    const alert = await screen.findByRole('alert');
    expect([...alert.children].map((p) => p.textContent)).toEqual([
      'Shorten the title to 256 characters.',
      'Shorten what you want to 10000 characters.',
      'Shorten when you would use it, or what happened, to 10000 characters.',
    ]);
    expect(store.feedback).toEqual([]);
    // A browser would cut a paste to a maxLength without saying so.
    for (const label of [TITLE, WANTED, CONTEXT]) expect(field(label).hasAttribute('maxlength')).toBe(false);
    expect(field(WANTED).value).toHaveLength(10001);

    type(TITLE, 'x'.repeat(256));
    type(WANTED, 'y'.repeat(10000));
    type(CONTEXT, 'z'.repeat(10000));
    send();
    await screen.findByRole('heading', { name: 'Sent' });
  });

  it.each([
    ['is refused', async () => false],
    ['breaks off', async () => { throw new Error('offline'); }],
  ])('keeps what was typed when sending %s, so that it can be sent again', async (_, failing) => {
    const store = await adminStore();
    const working = store.sendFeedback.bind(store);
    store.sendFeedback = failing;
    await renderForm(store);

    fillIn();
    send();

    expect((await screen.findByRole('alert')).textContent).toContain('Could not confirm that it was sent');
    // It may have arrived all the same. The link must not take the Admin away from the text.
    const all = screen.getByRole('link', { name: 'See all feedback' });
    expect(all.getAttribute('href')).toMatch(/^https:\/\/github\.com\/.*feedback$/);
    expect(all.getAttribute('target')).toBe('_blank');
    expect(field(WANTED).value).toBe('Photos that fill the screen.');
    expect(field(CONTEXT).value).toBe('Showing a Recipe to friends.');

    store.sendFeedback = working;
    send();
    await screen.findByRole('heading', { name: 'Sent' });
    expect(store.feedback).toHaveLength(1);
  });

  it('keeps what was typed when the session ends', async () => {
    const store = await adminStore();
    await renderForm(store);

    fillIn();
    await store.logOut();
    send();

    await screen.findByRole('alert');
    expect(field(WANTED).value).toBe('Photos that fill the screen.');
  });
});
