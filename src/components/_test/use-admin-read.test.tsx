// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import type { RecipeStore } from '../../lib/recipe-store';
import { useAdminRead } from '../use-admin-read';

afterEach(cleanup);

const account = { email: 'admin@example.test', password: 'correct horse' };

async function makeStore({ admin = true } = {}) {
  const store = new InMemoryRecipeStore([account]);
  if (admin) await store.logIn(account.email, account.password);
  return store;
}

// A read whose answers the test gives, in any order.
function heldRead() {
  const answers: { succeed: (value: string) => void; fail: () => void }[] = [];
  const read = vi.fn(
    (_store: RecipeStore) =>
      new Promise<string>((resolve, reject) => {
        answers.push({ succeed: resolve, fail: () => reject(new Error('offline')) });
      }),
  );
  return { read, answers };
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)));
const answer = async (give: () => void) => {
  give();
  await settle();
};
const back = (persisted = true) => fireEvent(window, Object.assign(new Event('pageshow'), { persisted }));

async function renderRead({ admin = true } = {}) {
  const store = await makeStore({ admin });
  const held = heldRead();
  const hook = renderHook(({ read }) => useAdminRead(store, read), {
    initialProps: { read: held.read as typeof held.read | null },
  });
  await settle();
  return { store, ...held, ...hook };
}

describe('useAdminRead', () => {
  it('reads from the store for an Admin', async () => {
    const { store, read, answers, result } = await renderRead();
    expect(read).toHaveBeenCalledExactlyOnceWith(store);
    expect(result.current).toMatchObject({ loggedIn: true, value: undefined, failed: false });

    await answer(() => answers[0].succeed('first'));
    expect(result.current).toMatchObject({ value: 'first', failed: false });
  });

  it('reads nothing for a Visitor, even on Back or when asked, until log in', async () => {
    const { store, read, result } = await renderRead({ admin: false });
    back();
    await act(() => result.current.readAgain());
    expect(result.current.loggedIn).toBe(false);
    expect(read).not.toHaveBeenCalled();

    await act(() => store.logIn(account.email, account.password));
    expect(read).toHaveBeenCalledOnce();
  });

  it('forgets the value and the failure on log out', async () => {
    const { store, answers, result } = await renderRead();
    await answer(() => answers[0].succeed('first'));
    back();
    await answer(() => answers[1].fail());
    expect(result.current).toMatchObject({ value: 'first', failed: true });

    await act(() => store.logOut());
    expect(result.current).toMatchObject({ loggedIn: false, value: undefined, failed: false });
  });

  it.each(['succeed', 'fail'] as const)('drops a read that lands after log out (%s)', async (outcome) => {
    const { store, answers, result } = await renderRead();
    await act(() => store.logOut());
    await answer(() => answers[0][outcome]('late'));
    expect(result.current).toMatchObject({ value: undefined, failed: false });

    await act(() => store.logIn(account.email, account.password));
    expect(result.current).toMatchObject({ loggedIn: true, value: undefined, failed: false });
  });

  it('drops a read from before log out that lands after the next log in', async () => {
    const { store, answers, result } = await renderRead();
    await act(() => store.logOut());
    await act(() => store.logIn(account.email, account.password));
    await answer(() => answers[0].succeed('old session'));
    expect(result.current.value).toBeUndefined();

    await answer(() => answers[1].succeed('new session'));
    expect(result.current.value).toBe('new session');
  });

  it('reads again only when Back restores the page', async () => {
    const { read, answers, result } = await renderRead();
    await answer(() => answers[0].succeed('first'));
    back(false);
    expect(read).toHaveBeenCalledOnce();

    back();
    await answer(() => answers[1].succeed('second'));
    expect(result.current.value).toBe('second');
  });

  it('keeps the newest answer when an older one lands last', async () => {
    const { answers, result } = await renderRead();
    back();
    await answer(() => answers[1].succeed('newest'));
    await answer(() => answers[0].succeed('older'));
    expect(result.current.value).toBe('newest');
  });

  it('drops an older answer that lands while the newest is still awaited', async () => {
    const { answers, result } = await renderRead();
    back();
    await answer(() => answers[0].succeed('older'));
    expect(result.current.value).toBeUndefined();
  });

  it('stays failed when the newest read fails and an older one then succeeds', async () => {
    const { answers, result } = await renderRead();
    back();
    await answer(() => answers[1].fail());
    await answer(() => answers[0].succeed('older'));
    expect(result.current).toMatchObject({ value: undefined, failed: true });
  });

  it('ignores an older failure', async () => {
    const { answers, result } = await renderRead();
    back();
    await answer(() => answers[1].succeed('newest'));
    await answer(() => answers[0].fail());
    expect(result.current).toMatchObject({ value: 'newest', failed: false });
  });

  it('keeps the value when a later read fails, and drops the failure on the next success', async () => {
    const { answers, result } = await renderRead();
    await answer(() => answers[0].succeed('first'));
    back();
    await answer(() => answers[1].fail());
    expect(result.current).toMatchObject({ value: 'first', failed: true });

    back();
    await answer(() => answers[2].succeed('third'));
    expect(result.current).toMatchObject({ value: 'third', failed: false });
  });

  it('settles readAgain once its answer is in', async () => {
    const { answers, result } = await renderRead();
    const settled = vi.fn();
    void result.current.readAgain().then(settled);
    await settle();
    expect(settled).not.toHaveBeenCalled();

    await answer(() => answers[1].succeed('again'));
    expect(settled).toHaveBeenCalledOnce();
    expect(result.current.value).toBe('again');
  });

  it('resets and reads again for a new read, and reads nothing for null', async () => {
    const { read, answers, result, rerender } = await renderRead();
    await answer(() => answers[0].succeed('first'));

    const other = heldRead();
    rerender({ read: other.read });
    expect(result.current.value).toBeUndefined();
    await answer(() => other.answers[0].succeed('other'));
    expect(result.current.value).toBe('other');

    rerender({ read: null });
    back();
    expect(result.current.value).toBeUndefined();
    expect(read).toHaveBeenCalledOnce();
    expect(other.read).toHaveBeenCalledOnce();
  });
});
