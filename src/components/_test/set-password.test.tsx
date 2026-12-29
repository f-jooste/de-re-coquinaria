// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SetPasswordForm from '../SetPasswordForm';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import type { EmailLink } from '../../lib/recipe-store';

afterEach(cleanup);

const EMAIL = 'admin@example.test';
const OLD = 'Old passw0rd!';
const NEW = 'New passw0rd!';
const INVALID = 'This link has expired or was already used.';

const makeStore = () => new InMemoryRecipeStore([{ email: EMAIL, password: OLD }]);
const query = ({ tokenHash, type }: EmailLink) => `?token_hash=${tokenHash}&type=${type}`;

function open(store = makeStore(), search = query(store.issueLink(EMAIL, 'recovery'))) {
  const onSaved = vi.fn();
  render(<SetPasswordForm store={store} search={search} onSaved={onSaved} />);
  return { store, onSaved };
}

// The button is disabled until the link has been read, and while saving.
async function save(password: string, repeat = password) {
  const button = screen.getByRole('button', { name: 'Save password' }) as HTMLButtonElement;
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Repeat new password'), { target: { value: repeat } });
  fireEvent.click(button);
}

const alertText = async () => (await screen.findByRole('alert')).textContent;

describe('SetPasswordForm', () => {
  it('saves the password, logs the Admin in and moves on', async () => {
    const { store, onSaved } = open();

    await save(NEW);

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await store.isLoggedIn()).toBe(true);
    await store.logOut();
    expect(await store.logIn(EMAIL, NEW)).toBe('ok');
  });

  it('works for an invitation', async () => {
    const store = makeStore();
    const { onSaved } = open(store, query(store.issueLink('new@example.test', 'invite')));

    await save(NEW);

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('logs no one in just by being opened', async () => {
    const { store } = open();
    await waitFor(() => expect((screen.getByRole('button', { name: 'Save password' }) as HTMLButtonElement).disabled).toBe(false));
    expect(await store.isLoggedIn()).toBe(false);
  });

  it('marks both fields as a new password and shows the rules', () => {
    open();
    for (const label of ['New password', 'Repeat new password']) {
      expect(screen.getByLabelText(label).getAttribute('autocomplete')).toBe('new-password');
    }
    screen.getByText('At least 10 characters, with a lowercase letter, an uppercase letter, a digit and a symbol.');
  });

  it('explains a mismatch without using the link', async () => {
    const { store, onSaved } = open();
    const sent = vi.spyOn(store, 'setPassword');

    await save(NEW, `${NEW}x`);

    expect(await alertText()).toBe('The passwords don’t match.');
    expect(sent).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it.each([
    ['too short', 'Aa1!aaaaa'],
    ['no lowercase', 'AAAAAAAA1!'],
    ['no uppercase', 'aaaaaaaa1!'],
    ['no digit', 'Aaaaaaaaa!'],
    ['no symbol', 'Aaaaaaaa11'],
  ])('refuses a password with %s before sending it', async (_, password) => {
    const { store } = open();
    const sent = vi.spyOn(store, 'setPassword');

    await save(password);

    expect(await alertText()).toMatch(/^That password is too weak\./);
    expect(sent).not.toHaveBeenCalled();
  });

  it('explains a password the store finds weak', async () => {
    const store = makeStore();
    store.setPassword = async () => 'weak-password';
    open(store);

    await save(NEW);

    expect(await alertText()).toMatch(/^That password is too weak\./);
  });

  it('refuses the current password, then saves a corrected one on the same link', async () => {
    const { onSaved } = open();

    await save(OLD);
    expect(await alertText()).toBe('That is your current password. Choose a different one.');

    await save(NEW);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('explains when saving cannot be reached', async () => {
    const store = makeStore();
    store.setPassword = async () => 'unavailable';
    open(store);

    await save(NEW);

    expect(await alertText()).toBe('Could not save. Check your connection and try again.');
  });

  it('says a used or expired link is no good, with a way to the login page', async () => {
    open(makeStore(), '?token_hash=gone&type=recovery');

    await save(NEW);

    await screen.findByText(INVALID);
    expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toMatch(/\/login\/$/);
    expect(screen.queryByLabelText('New password')).toBeNull();
  });

  it.each(['', '?type=recovery', '?token_hash=abc', '?token_hash=abc&type=signup'])(
    'says so at once when the address is "%s"',
    async (search) => {
      open(makeStore(), search);
      await screen.findByText(INVALID);
      expect(screen.queryByLabelText('New password')).toBeNull();
    },
  );

  it('lets the account in the link win over the one already logged in', async () => {
    const store = makeStore();
    await store.logIn(EMAIL, OLD);
    const { onSaved } = open(store, query(store.issueLink('new@example.test', 'invite')));

    await save(NEW);

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });
});

describe('SetPasswordForm: revealing a password', () => {
  it('reveals and hides each field on its own, without saving', async () => {
    const { onSaved } = open();
    const type = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).type;

    fireEvent.click(screen.getByRole('button', { name: 'Show new password' }));
    expect(type('New password')).toBe('text');
    expect(type('Repeat new password')).toBe('password');

    fireEvent.click(screen.getByRole('button', { name: 'Show repeat new password' }));
    expect(type('Repeat new password')).toBe('text');

    fireEvent.click(screen.getByRole('button', { name: 'Hide new password' }));
    expect(type('New password')).toBe('password');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
