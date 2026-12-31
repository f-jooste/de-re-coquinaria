// A stretch of a line: plain words, or the words of a Recipe Link with the Slug it leads to.
export interface LinePart {
  text: string;
  slug: string | null;
}

// A Recipe Link is written [words](slug). Only a Slug-shaped target counts, so web addresses stay as typed.
const RECIPE_LINK = /\[([^[\]\n]+)\]\(([\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*)\)/gu;

export function parseRecipeLinks(line: string): LinePart[] {
  const parts: LinePart[] = [];
  let from = 0;
  for (const match of line.matchAll(RECIPE_LINK)) {
    const [markup, text, slug] = match;
    if (slug !== slug.toLowerCase()) continue;
    if (match.index > from) parts.push({ text: line.slice(from, match.index), slug: null });
    parts.push({ text, slug });
    from = match.index + markup.length;
  }
  if (from < line.length) parts.push({ text: line.slice(from), slug: null });
  return parts;
}

export function plainText(line: string): string {
  return parseRecipeLinks(line).map((part) => part.text).join('');
}

// The words cannot hold square brackets, so any in the title become round ones.
export function recipeLink(title: string, slug: string): string {
  return `[${title.replaceAll('[', '(').replaceAll(']', ')')}](${slug})`;
}
