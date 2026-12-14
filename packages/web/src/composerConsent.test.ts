// @vitest-environment happy-dom

import { registerField } from '@stufftr/plugins/fields';
import type { ConsentSetting } from '@stufftr/plugins/types';
import { describe, expect, it } from 'vitest';

const servers: ConsentSetting = {
  id: 'upload-servers',
  uses: (input) => Array.isArray(input.blossomServers),
  beforePublish: true,
  withheld: (input) => {
    if (input.userServers === false) return undefined;
    const { blossomServers: _b, ...rest } = input;
    return rest;
  },
  values: (input) => input.blossomServers,
  messages: {
    label: 'Upload to their servers',
    withheld: 'Your own servers',
    disabled: 'Off: tick to allow',
  },
};

const manifest = (input: Record<string, unknown>) => ({
  id: `consent-${JSON.stringify(input).length}`,
  version: '1',
  fields: [
    { id: 'body', type: 'string', uiPlugin: 'textarea', mapTo: [{ kind: 1, target: 'content' }] },
    {
      id: 'photo',
      type: 'string',
      uiPlugin: 'consent-media',
      input,
      mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
    },
  ],
});

describe('consent in the composer (#598)', async () => {
  await import('./index');
  registerField({ id: 'consent-media', type: 'string', consent: [servers] });

  const make = async (m: unknown) => {
    const c = document.createElement('str-post-composer') as unknown as HTMLElement &
      Record<string, unknown> & { updateComplete: Promise<void> };
    c.manifest = m;
    c.autoPublish = true;
    document.body.appendChild(c);
    await c.updateComplete;
    return c;
  };
  const ticks = (c: HTMLElement) =>
    [...(c.shadowRoot?.querySelectorAll('str-tick-list') ?? [])] as unknown as {
      items: { id: string; checked: boolean }[];
    }[];

  it('asks at the field before first use, unticked for a manifest the app does not trust', async () => {
    const c = await make(manifest({ blossomServers: ['https://their.example'] }));
    const [atField, atPublish] = ticks(c);
    expect(atField?.items).toEqual([
      expect.objectContaining({ id: 'photo:upload-servers', checked: false }),
    ]);
    expect(atPublish?.items.map((i) => i.id)).toEqual(['photo:upload-servers']);
    const tickList = c.shadowRoot?.querySelector('str-tick-list');
    tickList?.dispatchEvent(
      new CustomEvent('change', { detail: { id: 'photo:upload-servers', checked: true } })
    );
    await c.updateComplete;
    // Ticked: no longer asked at the field, still listed next to Publish
    expect(ticks(c).map((t) => t.items.map((i) => i.checked))).toEqual([[true]]);
  });

  it('turns a field off that allows nothing else, saying why', async () => {
    const c = await make(manifest({ blossomServers: ['https://x.example'], userServers: false }));
    expect(c.shadowRoot?.textContent).toContain('Off: tick to allow');
  });
});
