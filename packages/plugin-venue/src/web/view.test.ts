// @vitest-environment happy-dom

import { registerManifest } from '@stufftr/manifest/registered';
import { registerAction } from '@stufftr/plugins/actions';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const findVenuePage = vi.hoisted(() => vi.fn());
vi.mock('../wikiSync', async (original) => ({
  ...(await original<typeof import('../wikiSync')>()),
  findVenuePage,
}));

import './view';
import type { StrVenueView } from './view';

// The browser says when the view is on screen
let onScreen: (() => void)[] = [];
beforeEach(() => {
  onScreen = [];
  findVenuePage.mockReset();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        onScreen.push(() => callback([{ isIntersecting: true }]));
      }
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

async function shown(isPublic = true): Promise<StrVenueView> {
  const view = document.createElement('str-venue-view') as StrVenueView;
  view.isPublic = isPublic;
  view.field = {
    id: 'location',
    type: 'geo',
    mapTo: [],
    input: { wikiEntity: 'some-venue' },
  } as never;
  view.value = {
    geohash: 'w4rqnzx',
    lat: 13.7,
    lon: 100.5,
    name: 'Blueprint',
    osmType: 'node',
    osmId: 1,
  } as never;
  document.body.append(view);
  await view.updateComplete;
  return view;
}
const row = (view: StrVenueView) =>
  [...(view.shadowRoot?.querySelectorAll('summary') ?? [])].some((s) =>
    s.textContent?.includes('Venue wiki page')
  );
const settle = async (view: StrVenueView) => {
  await new Promise((done) => setTimeout(done, 0));
  await view.updateComplete;
};

it('no wiki page row for a venue without a page; looked up only on screen (#705)', async () => {
  findVenuePage.mockResolvedValue(undefined);
  const view = await shown();
  expect(row(view)).toBe(false);
  expect(findVenuePage).not.toHaveBeenCalled();
  for (const show of onScreen) show();
  await settle(view);
  expect(findVenuePage).toHaveBeenCalledTimes(1);
  expect(row(view)).toBe(false);
  // The card drew the same place again: not looked up again
  onScreen = [];
  view.value = structuredClone(view.value);
  await settle(view);
  for (const show of onScreen) show();
  expect(findVenuePage).toHaveBeenCalledTimes(1);
});

it('shows the row once its page is found (#705)', async () => {
  findVenuePage.mockResolvedValue({ pubkey: 'a'.repeat(64), dTag: 'blueprint' });
  const view = await shown();
  for (const show of onScreen) show();
  await settle(view);
  expect(row(view)).toBe(true);
});

it('a venue of a post not known to be public is looked up only on opening the row (#705)', async () => {
  findVenuePage.mockResolvedValue(undefined);
  const view = await shown(false);
  for (const show of onScreen) show();
  await settle(view);
  expect(findVenuePage).not.toHaveBeenCalled();
  expect(row(view)).toBe(true);
  const details = [...(view.shadowRoot?.querySelectorAll('details') ?? [])].find((d) =>
    d.textContent?.includes('Venue wiki page')
  );
  if (!details) throw new Error('no row');
  details.open = true;
  details.dispatchEvent(new Event('toggle'));
  await settle(view);
  expect(findVenuePage).toHaveBeenCalledTimes(1);
  expect(view.shadowRoot?.textContent).toContain('No wiki page for this place yet');
});

it('offers to draft a page on a card one may edit, in an app with AI fill (#509)', async () => {
  const draftOf = (view: StrVenueView) => view.shadowRoot?.querySelector('str-venue-page-draft');
  const onCard = async (editable: boolean, mode = 'view') => {
    findVenuePage.mockResolvedValue(undefined);
    const view = await shown();
    const post = Object.assign(document.createElement('str-post'), {
      editable,
      mode: 'view',
    });
    const render = Object.assign(document.createElement('str-render'), { host: { mode } });
    post.attachShadow({ mode: 'open' }).append(render);
    render.attachShadow({ mode: 'open' }).append(view);
    document.body.append(post);
    for (const show of onScreen) show();
    await settle(view);
    return view;
  };
  expect(draftOf(await onCard(true))).toBeNull();
  const unregister = registerAction({ id: 'ai-fill', place: 'composer-menu' });
  expect(draftOf(await onCard(false))).toBeNull();
  expect(draftOf(await onCard(true, 'edit'))).toBeNull();
  const view = await onCard(true);
  const detail = { pubkey: 'a'.repeat(64), dTag: 'blueprint' };
  draftOf(view)?.dispatchEvent(new CustomEvent('wiki-entity-created', { detail }));
  await view.updateComplete;
  expect(draftOf(view)).toBeNull();
  expect(row(view)).toBe(true);
  unregister();
});

it('a place without a page is offered to Save by its id, in a public post only (#472)', async () => {
  findVenuePage.mockResolvedValue(undefined);
  registerManifest({ id: 'some-venue', version: '1', fields: [] } as never);
  const place = 'event-header';
  const stop = [
    registerAction({ id: 'save', place, tagName: 'x-save', takesIds: true }),
    registerAction({ id: 'enhance', place, tagName: 'x-enhance' }),
  ];
  const view = await shown();
  const save = view.shadowRoot?.querySelector('x-save') as unknown as Record<string, unknown>;
  expect([save.target, save.url]).toEqual(['osm:node:1', 'https://www.openstreetmap.org/node/1']);
  expect(view.shadowRoot?.querySelector('x-enhance')).toBeNull();
  // Save asks relays about the place: not for a post that may be private
  expect((await shown(false)).shadowRoot?.querySelector('x-save')).toBeNull();
  for (const unregister of stop) unregister();
});
