// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import LoginForm from '../LoginForm';
import HeaderAuth from '../HeaderAuth';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';

afterEach(cleanup);

const EMAIL = 'admin@example.test';
const PASSWORD = 'correct horse';
const makeStore = () => new InMemoryRecipeStore([{ email: EMAIL, password: PASSWORD }]);

// The button is disabled until the stored session has been read.
async function submit(email: string, password: string) {
  const button = screen.getByRole('button', { name: 'Log in' }) as HTMLButtonElement;
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(button);
}

describe('HeaderAuth', () => {
  it('shows a "Log in" link to a Visitor', async () => {
    render(<HeaderAuth store={makeStore()} />);
    const link = await screen.findByRole('link', { name: 'Log in' });
    expect(link.getAttribute('href')).toMatch(/\/login\/$/);
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Archived' })).toBeNull();
  });

  it('shows "Log out" to a logged-in Admin, and returns to "Log in" after logging out', async () => {
    const store = makeStore();
    await store.logIn(EMAIL, PASSWORD);
    render(<HeaderAuth store={store} />);

    expect((await screen.findByRole('link', { name: 'Archived' })).getAttribute('href')).toMatch(/\/archived\/$/);
    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    await screen.findByRole('link', { name: 'Log in' });
    expect(await store.isLoggedIn()).toBe(false);
  });
});

describe('HeaderAuth: failed log out', () => {
  it('says so and keeps "Log out" available', async () => {
    const store = makeStore();
    await store.logIn(EMAIL, PASSWORD);
    store.logOut = async () => {
      throw new Error('offline');
    };
    render(<HeaderAuth store={store} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Could not log out. Try again.');
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeNull();
  });
});

describe('LoginForm', () => {
  it('logs an Admin in with email and password', async () => {
    const store = makeStore();
    const onLoggedIn = vi.fn();
    render(<LoginForm store={store} onLoggedIn={onLoggedIn} />);

    await submit(EMAIL, PASSWORD);

    await waitFor(() => expect(onLoggedIn).toHaveBeenCalled());
    expect(await store.isLoggedIn()).toBe(true);
  });

  it('says so clearly when the credentials are wrong, and allows a retry', async () => {
    const onLoggedIn = vi.fn();
    render(<LoginForm store={makeStore()} onLoggedIn={onLoggedIn} />);

    await submit(EMAIL, 'wrong');
    expect((await screen.findByRole('alert')).textContent).toBe('Wrong email or password.');
    expect(onLoggedIn).not.toHaveBeenCalled();

    await submit(EMAIL, PASSWORD);
    await waitFor(() => expect(onLoggedIn).toHaveBeenCalled());
  });

  it('keeps the typed email and explains when the login cannot be reached', async () => {
    const store = makeStore();
    store.logIn = async () => 'unavailable';
    render(<LoginForm store={store} onLoggedIn={vi.fn()} />);

    await submit(EMAIL, PASSWORD);

    expect((await screen.findByRole('alert')).textContent).toBe('Could not log in. Check your connection and try again.');
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe(EMAIL);
  });

  it('tells an Admin who is already logged in, instead of asking again', async () => {
    const store = makeStore();
    await store.logIn(EMAIL, PASSWORD);
    render(<LoginForm store={store} />);

    await screen.findByText('You are logged in.');
    expect(screen.queryByLabelText('Password')).toBeNull();
  });
});

describe('LoginForm: forgot password', () => {
  const SENT = 'If that email has an account, a reset link is on its way';
  const forgot = () => screen.getByRole('button', { name: 'Forgot password?' }) as HTMLButtonElement;
  const emailInput = () => screen.getByLabelText('Email') as HTMLInputElement;

  // Renders the form, types the email and taps "Forgot password?".
  async function requestReset(store: InMemoryRecipeStore, email: string) {
    render(<LoginForm store={store} />);
    await waitFor(() => expect(forgot().disabled).toBe(false));
    fireEvent.change(emailInput(), { target: { value: email } });
    fireEvent.click(forgot());
  }

  it('sits below the password field and does not submit the login form', async () => {
    const store = makeStore();
    const logIn = vi.spyOn(store, 'logIn');
    await requestReset(store, EMAIL);

    await screen.findByText(SENT);
    expect(logIn).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Password').compareDocumentPosition(forgot())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('asks for the email first, sending nothing', async () => {
    const store = makeStore();
    await requestReset(store, '');

    expect((await screen.findByRole('alert')).textContent).toBe('Enter your email first');
    expect(store.resetRequests).toEqual([]);
  });

  it('sends nothing for a malformed email', async () => {
    const store = makeStore();
    await requestReset(store, 'admin');

    expect(store.resetRequests).toEqual([]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each([EMAIL, 'stranger@example.test'])('gives the same answer for %s', async (email) => {
    const store = makeStore();
    await requestReset(store, email);

    expect((await screen.findByRole('status')).textContent).toBe(SENT);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(store.resetRequests).toEqual([email]);
  });

  it('explains when there is no connection, keeping the typed email', async () => {
    const store = makeStore();
    store.requestPasswordReset = async () => 'unavailable';
    await requestReset(store, EMAIL);

    expect((await screen.findByRole('alert')).textContent)
      .toBe('Could not send the link. Check your connection and try again.');
    expect(emailInput().value).toBe(EMAIL);
    expect(forgot().disabled).toBe(false);
  });

  it('cannot be tapped again while the request is in progress', async () => {
    const store = makeStore();
    let answer = (_: 'sent') => {};
    const request = vi.fn(() => new Promise<'sent'>((resolve) => { answer = resolve; }));
    store.requestPasswordReset = request;
    await requestReset(store, EMAIL);

    expect(forgot().disabled).toBe(true);
    fireEvent.click(forgot());
    expect(request).toHaveBeenCalledTimes(1);

    answer('sent');
    await screen.findByText(SENT);
    expect(forgot().disabled).toBe(false);
  });
});

describe('LoginForm: revealing the password', () => {
  it('shows and hides what was typed, without logging in', async () => {
    const store = makeStore();
    const logIn = vi.spyOn(store, 'logIn');
    render(<LoginForm store={store} />);
    const input = screen.getByLabelText('Password') as HTMLInputElement;
    fireEvent.change(input, { target: { value: PASSWORD } });

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input.type).toBe('text');
    expect(input.value).toBe(PASSWORD);

    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input.type).toBe('password');
    expect(logIn).not.toHaveBeenCalled();
  });
});
