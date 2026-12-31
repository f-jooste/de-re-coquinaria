// Ticks are what a reader has marked off on a Recipe. They stay in this browser.
export interface Ticks {
  keys: string[];
  changedAt: number;
}

export const noTicks: Ticks = { keys: [], changedAt: 0 };

const lifetime = 12 * 60 * 60 * 1000;
const storageKey = (slug: string) => `de-re-coquinaria:ticks:${slug}`;

// A tick follows the line's text, not its position; identical lines are told apart by their order.
export function tickKeys(list: 'ingredient' | 'step', lines: string[]): string[] {
  const seen = new Map<string, number>();
  return lines.map((text) => {
    const nth = seen.get(text) ?? 0;
    seen.set(text, nth + 1);
    return JSON.stringify([list, text, nth]);
  });
}

export function unexpired(ticks: Ticks): Ticks {
  return Date.now() - ticks.changedAt < lifetime ? ticks : noTicks;
}

// Storage can be missing, full or forbidden; ticks then last only as long as the page.
export function loadTicks(slug: string): Ticks {
  try {
    const stored = localStorage.getItem(storageKey(slug));
    return stored === null ? noTicks : unexpired(JSON.parse(stored) as Ticks);
  } catch {
    return noTicks;
  }
}

export function saveTicks(slug: string, ticks: Ticks): void {
  try {
    localStorage.setItem(storageKey(slug), JSON.stringify(ticks));
  } catch {}
}

export function removeTicks(slug: string): void {
  try {
    localStorage.removeItem(storageKey(slug));
  } catch {}
}
