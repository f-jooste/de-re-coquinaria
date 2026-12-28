import { describe, expect, it } from 'vitest';
import SiteHeader from '../SiteHeader.astro';
import { createContainer } from '../../lib/testing/astro-container';

async function renderHeader() {
  const container = await createContainer();
  return container.renderToString(SiteHeader);
}

describe('SiteHeader', () => {
  it('links the logo home through the base-path helper', async () => {
    const html = await renderHeader();
    expect(html).toMatch(/<a class="site-logo" href="[^"]*\/"[^>]*>/);
  });

  it('links to all Recipes and to the Categories, both through the base-path helper', async () => {
    const html = await renderHeader();
    expect(html).toMatch(/href="[^"]*\/recipes\/"[^>]*>All recipes<\/a>/);
    expect(html).toMatch(/href="[^"]*\/#categories"[^>]*>Categories<\/a>/);
  });

  it('offers a Visitor "Log in" and no add, edit or log out control', async () => {
    const html = await renderHeader();
    expect(html).toMatch(/href="[^"]*\/login\/"[^>]*>\s*Log in\s*<\/a>/);
    const lower = html.toLowerCase();
    expect(lower).not.toContain('add recipe');
    expect(lower).not.toContain('log out');
  });
});
