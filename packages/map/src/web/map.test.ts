// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapOptions } from '../browser/leafletMap';
import type { MapItem } from '../mapItem';
import '../web';

const drawn = vi.hoisted(() => ({ options: undefined as unknown }));
vi.mock('@stufftr/signer', () => ({ fetchEvents: vi.fn(async () => []) }));
vi.mock('../browser/mountMap', () => ({
  mountMap: (_el: unknown, _store: unknown, options: unknown) => {
    drawn.options = options;
    return { update: () => {}, destroy: () => {}, ready: Promise.resolve(undefined) };
  },
}));

const bar: MapItem = { id: 'osm:node:1', name: 'Bar', lat: 1, lon: 2, ids: ['gplace:X'] };

const show = async (mode: 'browse' | 'pick') => {
  const map = document.createElement('str-map');
  map.mode = mode;
  document.body.append(map);
  await map.updateComplete;
  const events: { type: string; detail: unknown }[] = [];
  for (const name of ['select', 'point', 'bounds'])
    map.addEventListener(`str-map-${name}`, (e) =>
      events.push({ type: name, detail: (e as CustomEvent).detail })
    );
  return { map, events };
};

beforeEach(() => document.body.replaceChildren());

describe('<str-map>', () => {
  it('opens a place in a card and tells its ids', async () => {
    const { map, events } = await show('browse');
    map.state.select(bar);
    await map.updateComplete;
    expect(events).toEqual([
      {
        type: 'select',
        detail: { item: map.state.get().selected, links: ['osm:node:1', 'gplace:X'] },
      },
    ]);
    const card = map.shadowRoot?.querySelector('str-map-place');
    await card?.updateComplete;
    expect(card?.shadowRoot?.textContent).toContain('Google Maps ID');
    map.state.select(undefined);
    expect(events[1]).toEqual({ type: 'select', detail: { item: null, links: [] } });
  });

  it('doesn’t tell the page the ids only a private post knows (review on #727)', async () => {
    const { map, events } = await show('browse');
    map.state.select({ ...bar, privateIds: ['gplace:X'] });
    expect(events).toMatchObject([{ type: 'select', detail: { links: ['osm:node:1'] } }]);
  });

  it('lists its sources behind one button, to switch each on and off', async () => {
    const { map } = await show('browse');
    const root = map.shadowRoot;
    expect(root?.querySelector('.str-map-layers')).toBeNull();
    map.sources = ['a', 'b'].map((id) => ({
      id,
      label: id,
      query: async () => ({ success: true, data: [] }) as const,
    }));
    await map.updateComplete;
    const boxes = [...(root?.querySelectorAll<HTMLInputElement>('.str-map-layers input') ?? [])];
    expect(boxes.map((box) => box.checked)).toEqual([true, true]);
    boxes[1]?.click();
    await map.updateComplete;
    expect(map.state.get().sources.b?.hidden).toBe(true);
    const menu = root?.querySelector('details') as HTMLDetailsElement;
    menu.open = true;
    menu.dispatchEvent(new Event('toggle'));
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
    expect(menu.open).toBe(false);
  });

  it('chooses a point or a place in pick mode; one only Google has stays open', async () => {
    const { map, events } = await show('pick');
    (drawn.options as MapOptions).onPoint?.({ lat: 5, lon: 6 });
    map.state.select(bar);
    expect(events).toMatchObject([
      { type: 'point', detail: { point: { lat: 5, lon: 6 } } },
      { type: 'point', detail: { point: { lat: 1, lon: 2 }, item: { name: 'Bar' } } },
    ]);
    expect(map.state.get().selected).toBeUndefined();
    map.state.select({ ...bar, id: 'g', ids: ['gplace:Y'], offMap: true });
    expect(events.filter((e) => e.type === 'point')).toHaveLength(2);
    expect(map.state.get().selected?.id).toBe('g');
  });
});
