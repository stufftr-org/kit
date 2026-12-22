// @vitest-environment happy-dom

import { registerManifestAt } from '@stufftr/manifest/lookup';
import { registerField } from '@stufftr/plugins/fields';
import type { ConsentSetting } from '@stufftr/plugins/types';
import type { PublishRequest } from '@stufftr/posts';
import { describe, expect, it, vi } from 'vitest';
import './postElement';
import type { StrPostForm } from './postElement';
import type { StrRender } from './renderElement';

const requests: PublishRequest[] = [];
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  publishPost: async (request: PublishRequest) => {
    requests.push(request);
    return { events: [], afterPublishErrors: [] };
  },
}));

const servers: ConsentSetting = {
  id: 'upload-servers',
  uses: (input) => Array.isArray(input.blossomServers),
  beforePublish: true,
  withheld: (input) => {
    const { blossomServers: _b, ...rest } = input;
    return rest;
  },
  values: (input) => input.blossomServers,
  messages: { label: 'Upload to their servers', withheld: 'Your own servers', disabled: 'Off' },
};
registerField({
  id: 'consent-media',
  type: 'string',
  consent: [servers],
  input: {
    type: 'object',
    additionalProperties: false,
    properties: { blossomServers: { type: 'array', items: { type: 'string' } } },
  },
});

// A field that allows nothing but their servers: refusing turns it off
registerField({
  id: 'consent-only-media',
  type: 'string',
  consent: [
    {
      ...servers,
      id: 'their-servers-only',
      withheld: () => undefined,
      messages: { ...servers.messages, disabled: 'Off: tick to allow' },
    },
  ],
  input: {
    type: 'object',
    additionalProperties: false,
    properties: { blossomServers: { type: 'array', items: { type: 'string' } } },
  },
});

const envelope = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'consent-post',
  version: '1.0.0',
  metadata: { name: 'Consent' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: { type: 'StrPost', props: {}, children: ['body', 'photo'] },
          body: {
            type: 'StrTextarea',
            props: { label: 'Text', type: 'string', mapTo: [{ kind: 1, target: 'content' }] },
            children: [],
          },
          photo: {
            type: 'StrConsentMedia',
            props: {
              label: 'Photo',
              type: 'string',
              blossomServers: ['https://their.example'],
              mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
            },
            children: [],
          },
        },
      },
    },
  ],
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('consent in StrPost (#598, #698)', () => {
  it('asks at the field and next to Publish, and publishes with the choice', async () => {
    const unregister = registerManifestAt('consent-post', envelope);
    requests.length = 0;
    const el = document.createElement('str-post-form') as StrPostForm;
    Object.assign(el, { mode: 'compose', postType: 'consent-post', values: { body: 'hi' } });
    document.body.append(el);
    const render = () => el.shadowRoot?.querySelector('str-render') as StrRender | null;
    const inner = () => render()?.shadowRoot?.querySelector('str-post-form') as StrPostForm | null;
    for (let i = 0; i < 80 && !inner(); i++) {
      await settle();
      await el.updateComplete;
    }
    for (let i = 0; i < 6; i++) {
      await settle();
      await inner()?.updateComplete;
    }
    const lists = () =>
      [...(render()?.shadowRoot?.querySelectorAll('str-field-frame') ?? []), inner()].flatMap(
        (host) => [...(host?.shadowRoot?.querySelectorAll('str-tick-list') ?? [])]
      ) as unknown as {
        items: { id: string; checked: boolean }[];
      }[];
    expect(lists().map((list) => list.items.map((item) => item.id))).toEqual([
      ['photo:upload-servers'],
      ['photo:upload-servers'],
    ]);
    // Unticked: publishing withholds their servers
    inner()?.shadowRoot?.querySelector<HTMLButtonElement>('button.str-filled')?.click();
    for (let i = 0; i < 10; i++) await settle();
    expect(requests[0]?.choices).toEqual({ 'photo:upload-servers': false });
    const photo = requests[0]?.post.fields.find((field) => field.id === 'photo');
    expect(photo?.input?.blossomServers).toBeUndefined();
    el.remove();
    unregister();
  });

  it('turns a field off that allows nothing else, saying why', async () => {
    const only = structuredClone(envelope);
    only.id = 'consent-only-post';
    const photo = only.body[0]?.spec.elements.photo;
    if (photo) photo.type = 'StrConsentOnlyMedia';
    const unregister = registerManifestAt('consent-only-post', only);
    const el = document.createElement('str-post-form') as StrPostForm;
    Object.assign(el, { mode: 'compose', postType: 'consent-only-post', values: { body: 'hi' } });
    document.body.append(el);
    const render = () => el.shadowRoot?.querySelector('str-render') as StrRender | null;
    for (let i = 0; i < 80 && !render(); i++) {
      await settle();
      await el.updateComplete;
    }
    for (let i = 0; i < 10; i++) await settle();
    const frames = [...(render()?.shadowRoot?.querySelectorAll('str-field-frame') ?? [])];
    expect(frames.map((frame) => frame.shadowRoot?.textContent ?? '').join(' ')).toContain(
      'Off: tick to allow'
    );
    el.remove();
    unregister();
  });
});
