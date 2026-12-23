// @vitest-environment happy-dom
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it, vi } from 'vitest';
import type { PostAround } from './wikiPostContext';
import type { StrWikiSlug } from './wikiSlug';
import './wikiSlug';

const taken = new Set(['bitcoin-beer']);
vi.mock('../fetch', async (original) => {
  const { entityDTagFor } = await import('../disambiguation');
  return {
    ...(await original<typeof import('../fetch')>()),
    // The real check's order: the detail given, else the name alone, then the candidates
    checkEntitySlug: async (
      manifest: NostrPostManifest,
      values: Record<string, unknown>,
      options: { qualifier?: string; candidates?: string[] }
    ) => {
      const status = (q: string) =>
        taken.has(entityDTagFor(manifest, values, q) ?? '') ? 'taken' : 'free';
      const qualifier = options.qualifier ?? '';
      if (status(qualifier) === 'free') return { status: 'free', qualifier };
      const free = options.candidates?.find((c) => status(c) === 'free');
      return free ? { status: 'free', qualifier: free } : { status: 'taken', qualifier };
    },
  };
});

const post = {
  id: 'beer',
  version: '1',
  titleTemplate: { pattern: '{title} (Beer)', mode: 'raw' },
  dTagTemplate: { pattern: '{title}-(beer)', mode: 'raw' },
  fields: [{ id: 'title', type: 'string', uiPlugin: 'text', mapTo: [], required: true }],
} as unknown as NostrPostManifest;

/** A stand-in for the `<str-render>` drawing a post type: its post, mode and `/post` */
class FakeRender extends HTMLElement {
  post = post;
  host = { mode: 'compose' };
  values: Record<string, unknown> = {};
  runtime = { state: () => ({ post: this.values }) };
}
customElements.define('str-render', FakeRender);
customElements.define('str-post-form', class extends HTMLElement {});

const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

async function drawn(mode: string, values: Record<string, unknown>) {
  const render = document.createElement('str-render') as unknown as FakeRender;
  render.host = { mode };
  render.values = values;
  const root = render.attachShadow({ mode: 'open' });
  const postElement = document.createElement('str-post-form') as PostAround;
  const slug = document.createElement('str-wiki-slug') as StrWikiSlug;
  postElement.append(slug);
  root.append(postElement);
  document.body.append(render);
  await settle(450);
  await slug.updateComplete;
  return { render, postElement, slug };
}

describe('StrWikiSlug (Q20 on #698)', () => {
  it('says a free slug is free, while composing only', async () => {
    const { render, slug, postElement } = await drawn('compose', { title: 'Lager' });
    expect(slug._status).toBe('free');
    expect(slug.shadowRoot?.textContent).toContain('lager-beer');
    expect(postElement.dTag).toBeUndefined();
    render.remove();
    const edit = await drawn('edit', { title: 'Lager' });
    expect(edit.slug.shadowRoot?.textContent?.trim()).toBe('');
    edit.render.remove();
  });

  it('asks for a detail when the slug is taken; the post gets the qualified d-tag', async () => {
    const { render, slug, postElement } = await drawn('compose', { title: 'Bitcoin' });
    expect(slug._status).toBe('taken');
    expect(slug.shadowRoot?.querySelector('input')).not.toBeNull();
    slug._pick('Moonshine');
    expect(postElement.dTag).toBe('bitcoin-moonshine-beer');
    // The detail goes into the title's name part too (#705 review)
    expect(postElement.eventTitle).toBe('Bitcoin (Moonshine Beer)');
    await settle(450);
    expect(slug._status).toBe('free');
    render.remove();
  });

  it('drops a detail it found itself when the name changes; a chosen one stays (#705 review)', async () => {
    const { render, slug, postElement } = await drawn('compose', { title: 'Bitcoin' });
    // Taken: the first free suggestion was found for "Bitcoin"
    slug._qualifier = 'Moonshine';
    render.values = { title: 'Lager' };
    slug._schedule();
    expect(slug._qualifier).toBe('');
    expect(postElement.dTag).toBeUndefined();
    slug._pick('Pale');
    render.values = { title: 'Ale' };
    slug._schedule();
    expect(slug._qualifier).toBe('Pale');
    render.remove();
  });

  it('follows a changed name at once, not after the check (#705 review)', async () => {
    const { render, slug, postElement } = await drawn('compose', { title: 'Bitcoin' });
    slug._pick('Moonshine');
    render.values = { title: 'Satoshi' };
    slug._schedule();
    expect(postElement.dTag).toBe('satoshi-moonshine-beer');
    expect(postElement.eventTitle).toBe('Satoshi (Moonshine Beer)');
    render.values = { title: '' };
    slug._schedule();
    expect(postElement.dTag).toBeUndefined();
    expect(postElement.eventTitle).toBeUndefined();
    render.remove();
  });
});
