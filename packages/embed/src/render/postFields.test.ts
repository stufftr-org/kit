// @vitest-environment happy-dom
// In embed, above every package: a post's fields as `<str-render>` draws them, with the domains'
// field plugins (#691: the list field's lists, attached fields)

import { registerManifest } from '@stufftr/manifest/registered';
import { afterEach, describe, expect, it } from 'vitest';
import '@stufftr/list/web';
import '@stufftr/plugin-venue/web';
import '@stufftr/render/renderComponents';
import '@stufftr/web/components';
import '@stufftr/web/render';
import type { StrRender } from '@stufftr/web/render';

afterEach(() => document.body.replaceChildren());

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
});
