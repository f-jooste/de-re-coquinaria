import { describe, expect, it } from 'vitest';
import { parseRecipeLinks, plainText, recipeLink } from './recipe-links';

describe('parseRecipeLinks', () => {
  it('splits a line into words and the Recipe Links among them', () => {
    expect(parseRecipeLinks('Spoon [the salsa](salsa-verde) over [rice](rice-2).')).toEqual([
      { text: 'Spoon ', slug: null },
      { text: 'the salsa', slug: 'salsa-verde' },
      { text: ' over ', slug: null },
      { text: 'rice', slug: 'rice-2' },
      { text: '.', slug: null },
    ]);
  });

  it('takes any Slug a title can produce', () => {
    expect(parseRecipeLinks('[Crème](crème-brûlée)')).toEqual([{ text: 'Crème', slug: 'crème-brûlée' }]);
  });

  it.each([
    '[us](https://example.test/soup)',
    '[us](example.test)',
    '[us](/recipes/soup/)',
    '[us](Soup)',
    '[us](two words)',
    '[us]()',
    '[](soup)',
    'see https://example.test',
  ])('leaves %s as typed', (line) => {
    expect(parseRecipeLinks(line)).toEqual([{ text: line, slug: null }]);
  });
});

describe('plainText', () => {
  it('keeps the words of each Recipe Link and drops the markup', () => {
    expect(plainText('2 tbsp [green sauce](salsa-verde) [optional]')).toBe('2 tbsp green sauce [optional]');
  });
});

describe('recipeLink', () => {
  it.each([
    ['Miso glaze', 'Miso glaze'],
    ['Bread [no knead]', 'Bread (no knead)'],
    ['] Odd [', ') Odd ('],
  ])('writes a working link to "%s"', (title, words) => {
    expect(parseRecipeLinks(recipeLink(title, 'bread'))).toEqual([{ text: words, slug: 'bread' }]);
  });
});
