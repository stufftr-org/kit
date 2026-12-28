// @vitest-environment happy-dom

import { getManifest, registerManifest } from '@stufftr/manifest/registered';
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
vi.mock('@stufftr/manifest/lookup', async (original) => ({
  ...(await original<typeof import('@stufftr/manifest/lookup')>()),
  fetchManifestForEvent: vi.fn(async () => undefined),
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: vi.fn(async () => [
    wikiEvent('bitcoin', 'Bitcoin'),
    wikiEvent('bitcoin-history', 'bitcoin-history'),
    wikiEvent('bitcoin-beer', 'Bitcoin (Beer)'),
    wikiEvent('bitcoin-beer', 'Bitcoin (Beer)', 'pk2'),
    wikiEvent('bitcoin-brewery', 'Bitcoin (Brewery)'),
  ]),
}));

import './web';
import type { StrEntity } from './web';

/** An entity type as an envelope: its fields as `StrText`s of a `StrPost` (a body to draw) */
const entityEnvelope = (
  id: string,
  name: string,
  props: Record<string, unknown>,
  fields: { id: string; label: string; required?: boolean; mapTo: unknown[] }[]
) =>
  ({
    id,
    version: '1.0.0',
    metadata: { name },
    body: [
      {
        format: 'json-render@0.24',
        spec: {
          root: 'post',
          elements: {
            post: { type: 'StrPost', props, children: fields.map((f) => f.id) },
            ...Object.fromEntries(
              fields.map(({ id: field, ...rest }) => [
                field,
                { type: 'StrText', props: { type: 'string', ...rest }, children: [] },
              ])
            ),
          },
          state: {},
        },
      },
    ],
  }) as never;

const breweryManifest = entityEnvelope(
  'brewery-entity-test',
  'Brewery',
  {
    titleTemplate: { pattern: '{name} (Brewery)', mode: 'raw' },
    dTagTemplate: { pattern: '{name}-(brewery)', mode: 'raw' },
  },
  [
    { id: 'name', label: 'Name', required: true, mapTo: [{ kind: 30818, target: 'table' }] },
    { id: 'website', label: 'Website', mapTo: [{ kind: 30818, target: 'tag', tagName: 'i' }] },
  ]
);

/** The picker's internal state, which the tests drive and read */
interface PickerState {
  _query: string;
  _previewDTag?: string;
  _creating?: { prefill?: Record<string, unknown> };
  _onEntityCreated: (created: { dTag: string; pubkey: string }) => void;
  _onCreateRequest: () => void;
  _search: () => Promise<void>;
  _results: { event: { tags: string[][] }; versions: number }[];
}

async function pickerWithQuery(query: string, metadata: Record<string, unknown>) {
  const picker = document.createElement('str-entity') as StrEntity;
  picker.field = { id: 'brewery', input: metadata };
  document.body.appendChild(picker);
  await picker.updateComplete;
  const p = picker as unknown as PickerState;
  p._query = query;
  return { picker, p };
}

type DialogPost = HTMLElement & {
  postType?: string;
  values?: Record<string, unknown>;
  publisher?: (request: { post: unknown; values: Record<string, unknown> }) => Promise<unknown>;
};

describe('<str-entity> create', () => {
  it('opens a prefilled StrPost whose page is picked, to publish with the post (Q20)', async () => {
    registerManifest(breweryManifest);
    const { picker, p } = await pickerWithQuery('Moonshine', {
      entityManifest: 'brewery-entity-test',
    });
    const outer = vi.fn();
    document.body.addEventListener('str-value-changed', outer);

    p._onCreateRequest();
    await picker.updateComplete;
    const form = picker.shadowRoot?.querySelector('str-post') as DialogPost;
    expect(form).toBeTruthy();
    expect(form.postType).toBe('brewery-entity-test');
    expect(form.values).toEqual({ name: 'Moonshine' });
    // Nothing is published or uploaded from the dialog: the page goes with the post
    expect((form as DialogPost & { uploadLater?: boolean }).uploadLater).toBe(false);

    // A field change inside the dialog must not look like the picker's value
    form.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: 'x' },
        bubbles: true,
        composed: true,
      })
    );
    expect(outer).not.toHaveBeenCalled();

    // The dialog doesn't publish: its publisher hands the page to the picker, created with the post
    const values = { name: 'Moonshine', website: 'https://moonshine.example.com' };
    await form.publisher?.({ post: getManifest('brewery-entity-test'), values });
    await picker.updateComplete;

    expect(picker.value).toEqual({
      dTag: '',
      resolvedPubkey: '',
      externalIds: ['https://moonshine.example.com'],
      displayName: 'Moonshine',
      unlinked: true,
      prefill: values,
      createPage: true,
      filled: true,
    });
    expect(outer).toHaveBeenCalledTimes(1);
    expect(picker.shadowRoot?.querySelector('str-post')).toBeNull();
    document.body.removeEventListener('str-value-changed', outer);
  });

  it('prefills the name searched for', async () => {
    const { picker } = await pickerWithQuery('bitcoin', {
      entityManifest: 'brewery-entity-test',
    });
    await picker.updateComplete;
    // The list draws the button, not the picker
    const list = picker.shadowRoot?.querySelector('str-search-list');
    await list?.updateComplete;
    const root = list?.shadowRoot ?? list;
    root?.querySelector<HTMLElement>('.create-btn')?.click();
    await picker.updateComplete;
    const form = picker.shadowRoot?.querySelector('str-post') as DialogPost;
    expect(form.values).toEqual({ name: 'bitcoin' });
  });

  it('takes the name without a page, in a post but not on a wiki page (ADR-0032)', async () => {
    const nameButton = async (kind: number) => {
      const { picker } = await pickerWithQuery('bitcoin', {
        entityManifest: 'brewery-entity-test',
      });
      picker.field = {
        ...(picker.field as NonNullable<StrEntity['field']>),
        mapTo: [{ kind, target: 'tag', tagName: 'a' }],
      };
      await picker.updateComplete;
      const list = picker.shadowRoot?.querySelector('str-search-list');
      await list?.updateComplete;
      const button = (list?.shadowRoot ?? list)?.querySelector<HTMLElement>('.name-btn');
      return { picker, button };
    };
    expect((await nameButton(30818)).button).toBeFalsy();
    const { picker, button } = await nameButton(1);
    button?.click();
    expect([picker.value].flat()).toEqual([
      {
        dTag: '',
        resolvedPubkey: '',
        externalIds: [],
        displayName: 'bitcoin',
        unlinked: true,
        createPage: false,
      },
    ]);
  });

  it('makes a page of, and adds ids to, the one picked name (#982)', async () => {
    registerManifest(breweryManifest);
    const picker = document.createElement('str-entity') as StrEntity;
    picker.field = {
      id: 'brewery',
      type: 'ref[]',
      schema: { maxItems: 1 },
      input: { entityManifest: 'brewery-entity-test' },
      mapTo: [{ kind: 1, target: 'tag', tagName: 'a' }],
    } as StrEntity['field'];
    picker.value = [
      { dTag: '', resolvedPubkey: '', externalIds: [], displayName: 'Kout', unlinked: true },
    ];
    document.body.appendChild(picker);
    await picker.updateComplete;
    const find = <T extends HTMLElement>(css: string) => picker.shadowRoot?.querySelector<T>(css);
    const type = async (text: string) => {
      const input = find<HTMLInputElement>('.id-input') as HTMLInputElement;
      input.value = text;
      input.dispatchEvent(new Event('change'));
      await picker.updateComplete;
    };
    const ids = () => [picker.value].flat()[0]?.externalIds;
    await type('untappd.com/b/kout/5');
    await type('untappd:beer:5');
    await type('just words');
    expect(ids()).toEqual(['https://untappd.com/b/kout/5', 'untappd:beer:5']);
    find('str-removable-chip')?.dispatchEvent(new CustomEvent('str-remove'));
    await picker.updateComplete;
    expect(ids()).toEqual(['untappd:beer:5']);

    find('.chip-create')?.click();
    await picker.updateComplete;
    const form = find<DialogPost>('str-post');
    expect(form?.values).toEqual({ name: 'Kout' });
    await form?.publisher?.({ post: getManifest('brewery-entity-test'), values: { name: 'Kout' } });
    expect([picker.value].flat()).toMatchObject([
      { displayName: 'Kout', filled: true, createPage: true, externalIds: ['untappd:beer:5'] },
    ]);
  });

  it('lets the host take over with preventDefault', async () => {
    const { picker, p } = await pickerWithQuery('Other', { entityManifest: breweryManifest });
    picker.addEventListener('wiki-entity-create', (e) => e.preventDefault());
    p._onCreateRequest();
    await picker.updateComplete;
    expect(picker.shadowRoot?.querySelector('str-post')).toBeNull();
  });
});

describe('<str-entity> create with a flat manifest (review 6471350205)', () => {
  it('says it has no form to fill in, never composing a plain note', async () => {
    registerManifest({
      id: 'flat-entity-test',
      version: '1.0.0',
      metadata: { name: 'Distillery' },
      fields: [{ id: 'name', type: 'string', uiPlugin: 'text', mapTo: [] }],
    } as never);
    const { picker, p } = await pickerWithQuery('Spirit', { entityManifest: 'flat-entity-test' });
    p._onCreateRequest();
    await picker.updateComplete;
    expect(picker.shadowRoot?.querySelector('str-post')).toBeNull();
    expect(picker.shadowRoot?.querySelector('[part=error]')?.textContent).toContain(
      'Distillery has no form to fill in'
    );
    picker.remove();
  });
});

describe('<str-entity> search', () => {
  it('lists only entities of the picked type', async () => {
    registerManifest(
      entityEnvelope(
        'beer-entity-test',
        'Beer',
        {
          titleTemplate: { pattern: '{title} (Beer)', mode: 'raw' },
          dTagTemplate: { pattern: '{title}-(beer)', mode: 'raw' },
        },
        []
      )
    );
    const { p } = await pickerWithQuery('bitcoin', { entityManifest: 'beer-entity-test' });
    await p._search();
    expect(p._results.map((r) => r.event.tags[0]?.[1])).toEqual(['bitcoin-beer']);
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
    expect(p._results[0]?.versions).toBe(2);
    await picker.updateComplete;

    const row = picker.shadowRoot?.querySelector('.result-item');
    expect(row?.querySelector('.result-slug')?.textContent).toBe('bitcoin-beer');
    expect(row?.querySelector('.result-meta')?.textContent).toContain('2 versions');

    const rowPreview = row?.querySelector<HTMLButtonElement>('.preview-btn');
    expect(rowPreview).toBeTruthy();
    rowPreview?.click();
    await picker.updateComplete;
    const view = picker.shadowRoot?.querySelector('str-wiki-page');
    expect(view?.entityId).toBe('bitcoin-beer');
    expect(view?.postType).toBe('beer-entity-test');
    expect(picker.value).toBeUndefined();
  });

  it('leaves the post type of unknown types to the page (article text)', async () => {
    const { picker, p } = await pickerWithQuery('bitcoin', { entityManifest: 'not-registered' });
    p._previewDTag = 'bitcoin';
    await picker.updateComplete;
    const view = picker.shadowRoot?.querySelector('str-wiki-page');
    expect(view).toBeTruthy();
    expect(view?.postType).toBeUndefined();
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
    expect((picker as unknown as PickerState)._previewDTag).toBe('bitcoin-beer');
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
    const p = picker as unknown as PickerState;
    expect(p._creating?.prefill).toEqual({ name: 'Moonshine' });
    p._onEntityCreated({ dTag: 'moonshine-brewery', pubkey: 'pk' });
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
