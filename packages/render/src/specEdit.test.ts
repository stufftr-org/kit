import type { Spec } from '@stufftr/manifest/envelope';
import { describe, expect, it } from 'vitest';
import {
  addElement,
  freeId,
  moveElement,
  placeOf,
  removeElement,
  setElementKey,
  setProp,
} from './specEdit';

const spec: Spec = {
  root: 'page',
  elements: {
    page: {
      type: 'StrSplit',
      props: {},
      children: [],
      slots: { start: ['filter'], end: ['tabs'] },
    },
    filter: { type: 'StrSelect', props: { label: 'Genre' }, children: [] },
    tabs: { type: 'StrTabs', props: {}, children: ['scene', 'month'] },
    scene: { type: 'StrSection', props: { label: 'Scene' }, children: ['feed'] },
    month: { type: 'StrSection', props: { label: 'Month' }, children: [] },
    feed: { type: 'StrFeed', props: {}, children: [] },
  },
};

const data = (result: ReturnType<typeof addElement>) => {
  if (!result.success) throw new Error(`${result.error.code}: ${result.error.id}`);
  return result.data;
};

describe('editing a spec (#697)', () => {
  it('adds an element into children or a slot, at an index', () => {
    const added = data(addElement(spec, 'agenda', 'StrAgenda', { parent: 'month' }));
    expect(added.elements.month?.children).toEqual(['agenda']);
    expect(added.elements.agenda).toEqual({ type: 'StrAgenda', props: {}, children: [] });
    const slot = data(
      addElement(spec, 'stats', 'StrAggregate', { parent: 'page', slot: 'start', index: 0 })
    );
    expect(slot.elements.page?.slots?.start).toEqual(['stats', 'filter']);
  });

  it('refuses an id in use, a bad id, an unknown parent', () => {
    expect(addElement(spec, 'feed', 'StrFeed', { parent: 'month' })).toMatchObject({
      error: { code: 'duplicate-id' },
    });
    expect(addElement(spec, 'a/b', 'StrFeed', { parent: 'month' })).toMatchObject({
      error: { code: 'bad-id' },
    });
    expect(addElement(spec, 'x', 'StrFeed', { parent: 'nope' })).toMatchObject({
      error: { code: 'unknown-parent' },
    });
  });

  it('removes an element with what’s under it, not the root', () => {
    const removed = data(removeElement(spec, 'scene'));
    expect(removed.elements.scene).toBeUndefined();
    expect(removed.elements.feed).toBeUndefined();
    expect(removed.elements.tabs?.children).toEqual(['month']);
    expect(removeElement(spec, 'page')).toMatchObject({ error: { code: 'root' } });
  });

  it('keeps an element under a removed one that is placed elsewhere too', () => {
    const twice = data(moveElement(spec, 'month', { parent: 'tabs' }));
    const shared = {
      ...twice,
      elements: { ...twice.elements, month: { ...twice.elements.month, children: ['feed'] } },
    } as Spec;
    expect(data(removeElement(shared, 'scene')).elements.feed).toBeDefined();
  });

  it('orders and moves elements, never into themselves', () => {
    const first = data(moveElement(spec, 'month', { parent: 'tabs', index: 0 }));
    expect(first.elements.tabs?.children).toEqual(['month', 'scene']);
    const last = data(moveElement(spec, 'scene', { parent: 'tabs', index: 2 }));
    expect(last.elements.tabs?.children).toEqual(['month', 'scene']);
    const moved = data(moveElement(spec, 'feed', { parent: 'page', slot: 'end' }));
    expect(moved.elements.scene?.children).toEqual([]);
    expect(placeOf(moved, 'feed')).toEqual({ parent: 'page', slot: 'end', index: 1 });
    expect(moveElement(spec, 'tabs', { parent: 'scene' })).toMatchObject({
      error: { code: 'cycle' },
    });
  });

  it('sets and removes props, visible, repeat and on', () => {
    const labelled = data(setProp(spec, 'filter', 'label', 'Style'));
    expect(labelled.elements.filter?.props).toEqual({ label: 'Style' });
    expect(data(setProp(labelled, 'filter', 'label', undefined)).elements.filter?.props).toEqual(
      {}
    );
    const shown = data(
      setElementKey(spec, 'month', 'visible', { $state: '/host/signedIn', eq: true })
    );
    expect(shown.elements.month?.visible).toEqual({ $state: '/host/signedIn', eq: true });
    expect(
      data(setElementKey(shown, 'month', 'visible', undefined)).elements.month
    ).not.toHaveProperty('visible');
  });

  it('finds a free id', () => {
    expect(freeId(spec, 'StrListView')).toBe('list-view');
    expect(freeId(spec, 'StrFeed')).toBe('feed-2');
  });
});
