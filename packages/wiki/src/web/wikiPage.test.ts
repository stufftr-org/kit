// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

vi.mock('../wikiPageAt', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../wikiPageAt')>()),
  wikiPageOf: vi.fn(async () => null),
}));

import './wikiPage';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('<str-wiki-page>', () => {
  it('says nothing until it has a page to load, then what it found', async () => {
    const page = document.createElement('str-wiki-page');
    document.body.appendChild(page);
    await page.updateComplete;
    expect(page.shadowRoot?.textContent?.trim()).toBe('');

    page.entityId = 'nowhere';
    await page.updateComplete;
    await settle();
    await page.updateComplete;
    expect(page.shadowRoot?.textContent).toContain('found');
    page.remove();
  });
});
