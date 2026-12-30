import { describe, expect, it } from 'vitest';
import { parseRecipeLines, parseStepLines } from './recipe-lines';

describe('parseRecipeLines', () => {
  it('marks a colon-suffixed line as a heading', () => {
    const lines = parseRecipeLines(['For the sauce:', '1 tomato']);
    expect(lines).toEqual([
      { text: 'For the sauce:', heading: true },
      { text: '1 tomato', heading: false },
    ]);
  });

  it('marks no line as a heading when none end in a colon', () => {
    const lines = parseRecipeLines(['1 egg', '1 cup flour']);
    expect(lines.every((line) => !line.heading)).toBe(true);
  });
});

describe('parseStepLines', () => {
  it('numbers from 1 when there are no Sub-headings', () => {
    expect(parseStepLines(['Boil.', 'Chill.']).map((line) => line.number)).toEqual([1, 2]);
  });
});
