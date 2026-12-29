// @vitest-environment happy-dom
// In embed, above every package: a post's fields as `<str-render>` draws them, with the domains'
// field plugins (#691: the list field's lists, attached fields)

import '@stufftr/test-fixtures/igniteDom';
import { registerManifest } from '@stufftr/manifest/registered';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import '@stufftr/list/web';
import '@stufftr/plugin-venue/web';
import '@stufftr/render/renderComponents';
import '@stufftr/web/components';
import '@stufftr/web/render';
import type { StrRender } from '@stufftr/web/render';

afterEach(() => document.body.replaceChildren());
// A composing post loads its outbox part lazily: let all its files finish before the environment goes
afterAll(() => vi.dynamicImportSettled());

// The venue's type, with the lists a venue is saved to
registerManifest({
  id: 'venue-entity-v1',
  version: '1.0.0',
  fields: [],
  listType: 'venue',
  lists: [
    { id: 'want-to-go', label: 'Want to go' },
    { id: 'visited', label: 'Visited' },
  ],
});

const spec = {
  root: 'post',
  elements: {
    post: { type: 'StrPost', props: {}, children: ['venue', 'lists'] },
    venue: {
      type: 'StrVenue',
      props: { label: 'Venue', type: 'geo[]', wikiEntity: 'venue-entity-v1', mapTo: [] },
    },
    lists: {
      type: 'StrList',
      props: { label: 'Save the venue to lists', type: 'string[]', saveField: 'venue', mapTo: [] },
    },
  },
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('a post’s fields in <str-render> (#691)', () => {
  it('shows the lists of the type of the field a list field saves (its saveField)', async () => {
    const el = document.createElement('str-render') as StrRender;
    el.spec = spec as never;
    el.host = { mode: 'compose' };
    document.body.append(el);
    let input: (HTMLElement & { _presets?: Array<{ label: string }> }) | undefined;
    for (let i = 0; i < 40 && !input?._presets?.length; i++) {
      await settle();
      const frames = [...(el.shadowRoot?.querySelectorAll('str-field-frame') ?? [])];
      for (const frame of frames) await (frame as unknown as StrRender).updateComplete;
      input = frames
        .map((frame) => frame.shadowRoot?.querySelector('str-list-input'))
        .find(Boolean) as typeof input;
    }
    expect(input?._presets?.map((preset) => preset.label)).toEqual(['Want to go', 'Visited']);
  });

  it("draws an attached field only as its text field's button, also in a disclosure (UI finding 4.1 on #691)", async () => {
    const el = document.createElement('str-render') as StrRender;
    el.spec = {
      root: 'post',
      elements: {
        post: { type: 'StrPost', props: {}, children: ['review', 'linksDisclosure', 'tags'] },
        review: {
          type: 'StrTextarea',
          props: { label: 'Review', mapTo: [{ kind: 1, target: 'content' }] },
        },
        linksDisclosure: { type: 'StrDisclosure', props: { label: 'Links' }, children: ['links'] },
        links: { type: 'StrText', props: { label: 'Links', attachTo: 'review', mapTo: [] } },
        tags: { type: 'StrText', props: { label: 'Tags', attachTo: 'review', mapTo: [] } },
      },
    } as never;
    el.host = { mode: 'compose' };
    document.body.append(el);
    const frame = (id: string) =>
      [...(el.shadowRoot?.querySelectorAll('str-field-frame') ?? [])].find(
        (f) => (f as unknown as { field?: { id: string } }).field?.id === id
      ) as HTMLElement;
    // By time, not ticks: the disclosure loads lazily, slower on a slow machine
    const until = Date.now() + 5000;
    const drawn = () =>
      frame('links')?.hasAttribute('omitted') && frame('tags')?.hasAttribute('omitted');
    while (Date.now() < until && !drawn()) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      for (const each of el.shadowRoot?.querySelectorAll('str-field-frame') ?? [])
        await (each as unknown as StrRender).updateComplete;
    }
    expect(frame('links').closest('str-disclosure')).not.toBeNull();
    expect(frame('links').hasAttribute('omitted')).toBe(true);
    expect(frame('tags').hasAttribute('omitted')).toBe(true);
  });
});
