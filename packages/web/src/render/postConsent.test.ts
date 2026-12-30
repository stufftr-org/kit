// @vitest-environment happy-dom

import { registerManifestAt } from '@stufftr/manifest/lookup';
import { registerAction, type TextEventAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';
import type { ConsentSetting, PostField } from '@stufftr/plugins/types';
import type { PublishRequest } from '@stufftr/posts';
import { describe, expect, it, vi } from 'vitest';
import { setComposerDefaults } from '../composerDefaults';
import './postElement';
import type { StrPost } from './postElement';
import type { StrRender } from './renderElement';

// The plain Publish button, without ▾'s options
setComposerDefaults({ drafts: false });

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
const location: ConsentSetting = {
  id: 'keep-location',
  uses: (input) => input.keepMetadata === true,
  beforePublish: true,
  withheld: (input) => ({ ...input, keepMetadata: false }),
  values: (input) => input.keepMetadata,
  messages: { label: 'Keep the location', withheld: 'Removed' },
};
class ConsentMediaInput extends HTMLElement {
  field?: PostField;
}
customElements.define('consent-media-input', ConsentMediaInput);
registerField({
  id: 'consent-media',
  type: 'string',
  consent: [servers, location],
  inputTagName: 'consent-media-input',
  input: {
    type: 'object',
    additionalProperties: false,
    properties: {
      blossomServers: { type: 'array', items: { type: 'string' } },
      keepMetadata: { type: 'boolean' },
    },
  },
});

// A field that allows nothing but their servers: refusing turns it off
registerField({
  id: 'consent-only-media',
  type: 'string',
  inputTagName: 'consent-media-input',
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

describe('consent in StrPost (#598, #698)', () => {
  it('asks at the field and next to Publish, and publishes with the choice', async () => {
    const unregister = registerManifestAt('consent-post', envelope);
    requests.length = 0;
    const el = document.createElement('str-post') as StrPost;
    Object.assign(el, { mode: 'compose', postType: 'consent-post', values: { body: 'hi' } });
    document.body.append(el);
    const render = () => el.shadowRoot?.querySelector('str-render') as StrRender | null;
    const inner = () => render()?.shadowRoot?.querySelector('str-post') as StrPost | null;
    const lists = () =>
      [...(render()?.shadowRoot?.querySelectorAll('str-field-frame') ?? []), inner()].flatMap(
        (host) => [...(host?.shadowRoot?.querySelectorAll('str-tick-list') ?? [])]
      ) as unknown as {
        items: { id: string; checked: boolean }[];
      }[];
    // The first draw loads its parts, slower on a busy machine
    await vi.waitFor(
      () =>
        expect(lists().map((list) => list.items.map((item) => item.id))).toEqual([
          ['photo:upload-servers'],
          ['photo:upload-servers'],
        ]),
      { timeout: 5000 }
    );
    // Unticked: publishing withholds their servers
    inner()?.shadowRoot?.querySelector<HTMLButtonElement>('button.str-filled')?.click();
    await vi.waitFor(() => expect(requests).toHaveLength(1));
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
    const el = document.createElement('str-post') as StrPost;
    Object.assign(el, { mode: 'compose', postType: 'consent-only-post', values: { body: 'hi' } });
    document.body.append(el);
    const render = () => el.shadowRoot?.querySelector('str-render') as StrRender | null;
    const frames = () => [...(render()?.shadowRoot?.querySelectorAll('str-field-frame') ?? [])];
    await vi.waitFor(
      () =>
        expect(
          frames()
            .map((frame) => frame.shadowRoot?.textContent ?? '')
            .join(' ')
        ).toContain('Off: tick to allow'),
      { timeout: 5000 }
    );
    el.remove();
    unregister();
  });
});

describe('before Publish, a field works with what is agreed to (#880)', () => {
  /** The post with `props` for its photo field, drawn: its parts, and a click on a tickbox there */
  const draw = async (id: string, type: string, props: Record<string, unknown>) => {
    const own = structuredClone(envelope);
    own.id = id;
    const photo = own.body[0]?.spec.elements.photo;
    if (photo) Object.assign(photo, { type, props: { ...photo.props, ...props } });
    const unregister = registerManifestAt(id, own);
    const el = document.createElement('str-post') as StrPost;
    Object.assign(el, { mode: 'compose', postType: id });
    document.body.append(el);
    const roots = () =>
      [
        ...(el.shadowRoot
          ?.querySelector('str-render')
          ?.shadowRoot?.querySelectorAll('str-field-frame') ?? []),
      ].flatMap((frame) => frame.shadowRoot ?? []);
    const find = <T extends Element>(selector: string) =>
      roots().flatMap((root) => root.querySelector<T>(selector) ?? [])[0];
    const tick = (setting: string) =>
      find('str-tick-list')?.dispatchEvent(
        new CustomEvent('change', { detail: { id: `photo:${setting}`, checked: true } })
      );
    await vi.waitFor(() => expect(find('str-tick-list')).toBeTruthy(), { timeout: 5000 });
    return {
      find,
      tick,
      text: () =>
        roots()
          .map((root) => root.textContent)
          .join(' '),
      stop: () => {
        el.remove();
        unregister();
      },
    };
  };

  it('its input gets the settings without the unticked ones, each as it is ticked', async () => {
    const { find, tick, stop } = await draw('consent-input-post', 'StrConsentMedia', {
      keepMetadata: true,
    });
    const settings = () => find<ConsentMediaInput>('consent-media-input')?.field?.input;
    const blossomServers = ['https://their.example'];
    expect(settings()).toMatchObject({ keepMetadata: false });
    expect(settings()?.blossomServers).toBeUndefined();
    tick('upload-servers');
    await vi.waitFor(() => expect(settings()).toMatchObject({ blossomServers }));
    expect(settings()).toMatchObject({ keepMetadata: false });
    tick('keep-location');
    await vi.waitFor(() =>
      expect(settings()).toMatchObject({ blossomServers, keepMetadata: true })
    );
    stop();
  });

  it('it has no input while it can’t work without an unticked setting', async () => {
    const { find, tick, stop } = await draw('consent-off-post', 'StrConsentOnlyMedia', {});
    expect(find('consent-media-input')).toBeUndefined();
    tick('their-servers-only');
    await vi.waitFor(() => expect(find('consent-media-input')).toBeTruthy());
    stop();
  });

  it('files pasted into a text go by what its photo field may do', async () => {
    const pasted: PostField['input'][] = [];
    for (const field of ['consent-media', 'consent-only-media'])
      registerAction<TextEventAction>({
        id: `${field}-paste`,
        label: 'Paste',
        field,
        trigger: 'paste',
        run: async ({ attachedField }) => {
          pasted.push(attachedField?.input);
        },
      });
    const paste = (find: (selector: string) => Element | undefined) =>
      find('textarea')?.dispatchEvent(new Event('paste'));

    const own = await draw('consent-paste-post', 'StrConsentMedia', { attachTo: 'body' });
    paste(own.find);
    expect(pasted).toHaveLength(1);
    expect(pasted[0]?.blossomServers).toBeUndefined();
    own.tick('upload-servers');
    await vi.waitFor(() => {
      paste(own.find);
      expect(pasted[pasted.length - 1]?.blossomServers).toEqual(['https://their.example']);
    });
    own.stop();

    pasted.length = 0;
    const only = await draw('consent-paste-off-post', 'StrConsentOnlyMedia', { attachTo: 'body' });
    paste(only.find);
    expect(pasted).toEqual([]);
    expect(only.text()).toContain('Off: tick to allow');
    only.stop();
  });
});
