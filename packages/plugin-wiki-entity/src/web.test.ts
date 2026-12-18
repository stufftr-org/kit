// @vitest-environment happy-dom

import { registerManifest } from '@stufftr/manifest/registered';
import { describe, expect, it, vi } from 'vitest';

const wikiEvent = (d: string, title: string, pubkey = 'pk') => ({
  id: `${d}-${pubkey}`,
  pubkey,
  sig: 's',
  kind: 30818,
  created_at: 1,
  content: '',
  tags: [
    ['d', d],
    ['title', title],
  ],
});

// Relay results for "bitcoin": general wiki articles plus one beer entity
// The wiki view looks up the manifest of the page it shows: none here
vi.mock('@stufftr/manifest/lookup', () => ({
  fetchManifestForEvent: vi.fn(async () => undefined),
}));
vi.mock('@stufftr/signer', () => ({
  fetchEvents: vi.fn(async () => [
    wikiEvent('bitcoin', 'Bitcoin'),
    wikiEvent('bitcoin-history', 'bitcoin-history'),
    wikiEvent('bitcoin-beer', 'Bitcoin (Beer)'),
    wikiEvent('bitcoin-beer', 'Bitcoin (Beer)', 'pk2'),
    wikiEvent('bitcoin-brewery', 'Bitcoin (Brewery)'),
  ]),
  // The wiki composer listens for it to show "Waiting for your signer…"
  SIGNING_EVENT: 'stufftr:signing',
}));

import './web';
import type { StrEntity } from './web';

const breweryManifest = {
  id: 'brewery-entity-test',
  version: '1.0.0',
  wikiConfig: {
    titleTemplate: { pattern: '{name} (Brewery)', mode: 'raw' },
    dTagTemplate: { pattern: '{name}-(brewery)', mode: 'raw' },
  },
  fields: [
    {
      id: 'name',
      type: 'string',
      uiPlugin: 'text',
      required: true,
      mapTo: [{ kind: 30818, target: 'table' }],
    },
  ],
  metadata: { name: 'Brewery' },
} as never;

async function pickerWithQuery(query: string, metadata: Record<string, unknown>) {
  const picker = document.createElement('str-entity') as StrEntity;
  picker.field = { id: 'brewery', input: metadata };
  document.body.appendChild(picker);
  await picker.updateComplete;
  // biome-ignore lint/suspicious/noExplicitAny: driving private state in a test
  const p = picker as any;
  p._query = query;
  return { picker, p };
}

describe('<str-entity> create', () => {
  it('opens a prefilled composer whose page is picked, to publish with the post', async () => {
    registerManifest(breweryManifest);
    const { picker, p } = await pickerWithQuery('Moonshine', {
      entityManifest: 'brewery-entity-test',
    });
    const outer = vi.fn();
    document.body.addEventListener('str-value-changed', outer);

    p._onCreateRequest();
    await picker.updateComplete;
    const composer = picker.shadowRoot?.querySelector('str-wiki-composer') as HTMLElement & {
      prefill?: Record<string, unknown>;
      entityId?: string;
    };
    expect(composer).toBeTruthy();
    expect(composer.prefill).toEqual({ name: 'Moonshine' });
    // moonshine-brewery is free, so the d-tag comes from the manifest template
    expect(composer.entityId).toBeUndefined();

    // A field change inside the dialog must not look like the picker's value
    composer.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: 'x' },
        bubbles: true,
        composed: true,
      })
    );
    expect(outer).not.toHaveBeenCalled();

    // The dialog doesn't publish: its form becomes the entity, created with the post
    composer.dispatchEvent(
      new CustomEvent('str-wiki-submit', {
        detail: {
          event: {
            tags: [
              ['d', 'moonshine-(brewery)'],
              ['title', 'Moonshine (Brewery)'],
              ['i', 'https://moonshine.example.com'],
            ],
          },
          formData: { name: 'Moonshine', website: 'https://moonshine.example.com' },
        },
        bubbles: true,
        composed: true,
      })
    );
    await picker.updateComplete;

    expect(picker.value).toEqual({
      dTag: '',
      resolvedPubkey: '',
      externalIds: ['https://moonshine.example.com'],
      displayName: 'Moonshine',
      unlinked: true,
      prefill: { name: 'Moonshine', website: 'https://moonshine.example.com' },
      createPage: true,
      filled: true,
    });
    expect(outer).toHaveBeenCalledTimes(1);
    expect(picker.shadowRoot?.querySelector('str-wiki-composer')).toBeNull();
    document.body.removeEventListener('str-value-changed', outer);
  });

  it('leaves a taken name to the composer to make distinct', async () => {
    // The mocked relays have bitcoin-brewery; the composer asks for a distinct slug
    const { picker, p } = await pickerWithQuery('bitcoin', { entityManifest: breweryManifest });
    p._onCreateRequest();
    await picker.updateComplete;
    const composer = picker.shadowRoot?.querySelector('str-wiki-composer') as HTMLElement & {
      entityId?: string;
      prefill?: Record<string, unknown>;
    };
    expect(composer.entityId).toBeUndefined();
    expect(composer.prefill).toEqual({ name: 'bitcoin' });
  });

  it('lets the host take over with preventDefault', async () => {
    const { picker, p } = await pickerWithQuery('Other', { entityManifest: breweryManifest });
    picker.addEventListener('wiki-entity-create', (e) => e.preventDefault());
    p._onCreateRequest();
    await picker.updateComplete;
    expect(picker.shadowRoot?.querySelector('str-wiki-composer')).toBeNull();
  });
});

describe('<str-entity> search', () => {
  it('lists only entities of the picked type', async () => {
    registerManifest({
      id: 'beer-entity-test',
      version: '1.0.0',
      wikiConfig: {
        titleTemplate: { pattern: '{title} (Beer)', mode: 'raw' },
        dTagTemplate: { pattern: '{title}-(beer)', mode: 'raw' },
      },
      fields: [],
    } as never);
    const { p } = await pickerWithQuery('bitcoin', { entityManifest: 'beer-entity-test' });
    await p._search();
    expect(p._results.map((r: { event: { tags: string[][] } }) => r.event.tags[0]?.[1])).toEqual([
      'bitcoin-beer',
    ]);
  });

  it('is unscoped when the entity manifest is unknown', async () => {
    const { p } = await pickerWithQuery('bitcoin', { entityManifest: 'not-registered' });
    await p._search();
    expect(p._results).toHaveLength(4);
  });
});

describe('<str-entity> result details and preview', () => {
  it('counts versions per entity and previews without selecting', async () => {
    const { picker, p } = await pickerWithQuery('bitcoin', { entityManifest: 'beer-entity-test' });
    await p._search();
    expect(p._results[0].versions).toBe(2);
    await picker.updateComplete;

    const row = picker.shadowRoot?.querySelector('.result-item');
    expect(row?.querySelector('.result-slug')?.textContent).toBe('bitcoin-beer');
    expect(row?.querySelector('.result-meta')?.textContent).toContain('2 versions');

    const rowPreview = row?.querySelector<HTMLButtonElement>('.preview-btn');
    expect(rowPreview).toBeTruthy();
    rowPreview?.click();
    await picker.updateComplete;
    const view = picker.shadowRoot?.querySelector('str-wiki-view') as HTMLElement & {
      entityId?: string;
      manifest?: { id: string };
    };
    expect(view?.entityId).toBe('bitcoin-beer');
    expect(view?.manifest?.id).toBe('beer-entity-test');
    expect(picker.value).toBeUndefined();
  });

  it('leaves the manifest of unknown types to the view (article text)', async () => {
    const { picker, p } = await pickerWithQuery('bitcoin', { entityManifest: 'not-registered' });
    p._previewDTag = 'bitcoin';
    await picker.updateComplete;
    const view = picker.shadowRoot?.querySelector('str-wiki-view') as HTMLElement & {
      manifest?: { id: string };
    };
    expect(view?.manifest).toBeUndefined();
  });

  it('offers a preview of the selected entity', async () => {
    const { picker } = await pickerWithQuery('', {});
    picker.value = { dTag: 'bitcoin-beer', resolvedPubkey: 'pk', externalIds: [] };
    await picker.updateComplete;
    expect(picker.shadowRoot?.querySelector('.selected-slug')?.textContent).toBe('bitcoin-beer');
    const selectedPreview = picker.shadowRoot?.querySelector<HTMLButtonElement>('.preview-btn');
    expect(selectedPreview).toBeTruthy();
    selectedPreview?.click();
    // happy-dom mis-renders this re-render (verified in Chrome), so check the state it drives
    // biome-ignore lint/suspicious/noExplicitAny: reading private state in a test
    expect((picker as any)._previewDTag).toBe('bitcoin-beer');
  });
});

describe('<str-entity> unlinked entities', () => {
  it('shows them with "Create page"; the created page takes their place with their links', async () => {
    registerManifest(breweryManifest);
    const picker = document.createElement('str-entity') as StrEntity;
    picker.field = {
      id: 'brewery',
      type: 'ref[]',
      input: { entityManifest: 'brewery-entity-test' },
    };
    const unlinked = {
      dTag: '',
      resolvedPubkey: '',
      externalIds: ['https://www.instagram.com/moon'],
      displayName: 'Moonshine',
      unlinked: true as const,
      prefill: { name: 'Moonshine' },
    };
    // A nameless unlinked value only keeps an event's links: not shown
    const links = { dTag: '', resolvedPubkey: '', externalIds: ['x'], unlinked: true as const };
    picker.value = [unlinked, links];
    document.body.appendChild(picker);
    await picker.updateComplete;
    const chips = picker.shadowRoot?.querySelectorAll('.selected') ?? [];
    expect(chips.length).toBe(1);
    expect(chips[0]?.textContent).toContain('no page yet');

    picker.shadowRoot?.querySelector<HTMLButtonElement>('.chip-create')?.click();
    // biome-ignore lint/suspicious/noExplicitAny: driving private state in a test
    const p = picker as any;
    expect(p._creating.prefill).toEqual({ name: 'Moonshine' });
    p._onEntityCreated(
      new CustomEvent('created', { detail: { dTag: 'moonshine-brewery', pubkey: 'pk' } })
    );
    expect(picker.value).toEqual([
      links,
      {
        dTag: 'moonshine-brewery',
        resolvedPubkey: 'pk',
        externalIds: ['https://www.instagram.com/moon'],
        displayName: 'moonshine-brewery',
      },
    ]);
    picker.remove();
  });
});

describe('<str-wiki-entity-view> page links', () => {
  it("links each page to the app's own page for it, when the app has one", async () => {
    const { setEntityPageHref } = await import('./entityPageHref');
    registerManifest(breweryManifest);
    setEntityPageHref((entity, manifest) =>
      manifest?.id === 'brewery-entity-test' ? `#/brewery/${entity.dTag}` : undefined
    );
    const view = document.createElement('str-wiki-entity-view') as HTMLElement & {
      value: unknown;
      field: unknown;
      updateComplete: Promise<boolean>;
    };
    view.field = {
      id: 'brewery',
      type: 'ref[]',
      uiPlugin: 'entity',
      input: { value: { schema: { maxItems: 1 } }, entityManifest: 'brewery-entity-test' },
      mapTo: [{ kind: 1, target: 'tag', tagName: 'a' }],
    };
    view.value = [
      { dTag: 'jam-(brewery)', resolvedPubkey: 'pk', externalIds: [], displayName: 'JAM' },
    ];
    document.body.appendChild(view);
    await view.updateComplete;
    const link = view.shadowRoot?.querySelector('a.open');
    expect(link?.getAttribute('href')).toBe('#/brewery/jam-(brewery)');
    expect(link?.textContent?.trim()).toBe('Open page');
    setEntityPageHref(undefined);
    view.value = [...(view.value as unknown[])];
    await view.updateComplete;
    expect(view.shadowRoot?.querySelector('a.open')).toBeNull();
    view.remove();
  });
});
