// The address a title asks for. The RecipeStore adds -2, -3 and so on when it is taken.
export function recipeSlug(title: string): string {
  const words = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+/, '');
  // A file name holds 255 bytes, and a letter can take three.
  const slug = [...words].slice(0, 80).join('').replace(/-+$/, '');
  return slug || 'recipe';
}
