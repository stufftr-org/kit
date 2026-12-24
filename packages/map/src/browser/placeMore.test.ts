// @vitest-environment happy-dom
import { registerComponent } from '@stufftr/plugins/components';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MapItem } from '../mapItem';
import '../web/placeCard';
import { mountPlaceMore, placeMoreKey } from './placeMore';

vi.mock('@stufftr/signer', () => ({ fetchEvents: vi.fn(async () => []) }));

const bar: MapItem = {
  id: 'osm:node:1',
  name: 'Bar',
  lat: 1,
  lon: 2,
  hours: 'Mo',
  phone: '+1',
  ids: ['gplace:X'],
};
const outcome = { drawn: true, missing: ['hours'] };
class Detail extends HTMLElement {
  connectedCallback() {
    queueMicrotask(() =>
      this.dispatchEvent(new CustomEvent('str-place-detail-ready', { detail: outcome }))
    );
  }
}
customElements.define('test-detail', Detail);
customElements.define('test-feed', class extends HTMLElement {});

const undo: (() => void)[] = [];
const register = (id: string, tagName: string) =>
  undo.push(registerComponent({ id, tagName, input: {} }));
afterEach(() => {
  for (const stop of undo.splice(0)) stop();
  document.body.replaceChildren();
  outcome.drawn = true;
});

const holder = () => document.body.appendChild(document.createElement('div'));

describe('what a card shows of a place (#681)', () => {
  it('its whole page with a post type, filled from the item', async () => {
    register('str-place-detail', 'test-detail');
    const box = holder();
    expect(await mountPlaceMore(box, bar, { placeType: 'place-v1', reviews: true })).toEqual({
      shows: 'page',
      missing: ['hours'],
    });
    expect(box.firstElementChild).toMatchObject({
      localName: 'test-detail',
      hidden: false,
      postType: 'place-v1',
      facts: { hours: 'Mo' },
      place: { osmId: '1', googlePlaceId: 'X' },
    });
  });

  it('the posts about it when there is no page to draw, or nothing draws one', async () => {
    register('str-feed', 'test-feed');
    const options = { placeType: 'place-v1', reviews: true };
    const box = holder();
    expect(await mountPlaceMore(box, bar, options)).toEqual({ shows: 'posts' });
    register('str-place-detail', 'test-detail');
    outcome.drawn = false;
    expect(await mountPlaceMore(box, bar, options)).toEqual({ shows: 'posts' });
    // `#i`: relays ignore a filter named `i` and send any posts
    expect(box.firstElementChild).toMatchObject({
      localName: 'test-feed',
      tagFilters: { '#i': ['osm:node:1', 'gplace:X'] },
    });
    expect(await mountPlaceMore(box, bar, { placeType: 'place-v1' })).toEqual({});
    expect(box.childElementCount).toBe(0);
  });

  it('is asked again for another place or type, not for new facts', () => {
    const options = { placeType: 'a' };
    expect(placeMoreKey(bar, options)).toBe(placeMoreKey({ ...bar, phone: '1' }, options));
    expect(placeMoreKey(bar, options)).not.toBe(placeMoreKey({ ...bar, id: '2' }, options));
    expect(placeMoreKey(bar, {})).toBe('');
  });

  it('says when only a private post tells of the place (#727)', async () => {
    register('str-place-detail', 'test-detail');
    const told = async (item: MapItem) => {
      const box = holder();
      await mountPlaceMore(box, item, { placeType: 'place-v1' });
      return (box.firstElementChild as { isPrivate?: boolean } | null)?.isPrivate;
    };
    expect(await told({ ...bar, privateIds: ['osm:node:1'] })).toBe(true);
    expect(await told(bar)).toBe(false);
  });

  it("replaces the Lit card's facts and buttons", async () => {
    register('str-place-detail', 'test-detail');
    const card = document.createElement('str-map-place');
    Object.assign(card, { item: bar, reviews: true, page: null, placeType: 'place-v1' });
    document.body.append(card);
    await card.updateComplete;
    const text = () => card.shadowRoot?.querySelector('.str-place')?.textContent ?? '';
    expect(text()).toContain('Mo');
    await vi.waitFor(() => expect(card._shown.shows).toBe('page'));
    await card.updateComplete;
    // Only what the page lacks
    expect(text()).toContain('Mo');
    expect(text()).not.toContain('+1');
    expect(text()).not.toContain('Add a review');
    expect(card.shadowRoot?.querySelector('[data-link="osm"]')).toBeTruthy();
  });
});
