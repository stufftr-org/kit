// @vitest-environment happy-dom

import { registerManifest } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { RenderComponent } from '@stufftr/render/components';
import type { Spec } from '@stufftr/render/specTypes';
import { describe, expect, it } from 'vitest';
import './composeLinked';
import type { StrComposeLinked } from './composeLinked';
import './renderElement';
import type { StrRender } from './renderElement';

customElements.define('test-add', class extends HTMLElement {});
/** How often the list below was asked to load again */
let loads = 0;
customElements.define(
  'test-list',
  class extends HTMLElement {
    refresh() {
      loads += 1;
    }
  }
);

const button: RenderComponent = {
  type: 'StrButton',
  tagName: () => 'test-add',
  props: ['label'],
  slots: [],
  events: { press: 'click' },
};

const media: NostrPostManifest = {
  id: 'linked-media-v1',
  version: '1',
  metadata: { name: 'Photo' },
  fields: [
    { id: 'caption', type: 'string', uiPlugin: 'text', mapTo: [{ kind: 1, target: 'content' }] },
    {
      id: 'event',
      type: 'string[]',
      uiPlugin: 'reference',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'a' }],
    },
  ],
};

const spec = {
  root: 'add',
  elements: {
    add: {
      type: 'StrButton',
      props: { label: 'Add' },
      on: {
        press: {
          action: 'composeLinked',
          params: {
            manifest: 'linked-media-v1',
            links: [
              { from: 'page', to: 'event', checked: true },
              { from: 'location', checked: true },
            ],
          },
        },
      },
    },
  },
} as unknown as Spec;

const pk = 'a'.repeat(64);
const address = `31923:${pk}:gig`;
const venue = `30818:${pk}:garage-venue`;

async function settle(...elements: Array<{ updateComplete: Promise<unknown> }>): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const el of elements) await el.updateComplete;
  }
}

describe('composeLinked in <str-compose-linked>', () => {
  it('opens StrPost composing the post type: its field links the viewed post, the venue an `a` tag', async () => {
    registerManifest(media);
    const frame = document.createElement('str-compose-linked') as StrComposeLinked;
    const render = document.createElement('str-render') as StrRender;
    render.components = (type) => (type === 'StrButton' ? button : undefined);
    render.spec = spec;
    render.host = { mode: 'view', event: { address, links: [address] } };
    // The viewed post's values: its venue
    render.state = { post: { location: venue } };
    frame.append(render);
    document.body.append(frame);
    await settle(frame, render);

    render.shadowRoot?.querySelector<HTMLElement>('test-add')?.click();
    await settle(frame, render);

    const dialog = frame.shadowRoot?.querySelector('str-dialog');
    expect(dialog?.hasAttribute('open')).toBe(true);
    expect(dialog?.getAttribute('heading')).toBe('Add: Photo');
    const composer = frame.shadowRoot?.querySelector('str-post') as
      | (HTMLElement & { postType?: string; values?: Record<string, unknown> })
      | null;
    expect(composer?.postType).toBe('linked-media-v1');
    expect(composer?.values).toEqual({ event: [address] });
    const also = frame.shadowRoot?.querySelector<HTMLInputElement>('.also input');
    expect(also?.checked).toBe(true);
    expect((composer as { extraTags?: string } | null)?.extraTags).toBe(`a:${venue}`);
    also?.click();
    await settle(frame);
    const after = frame.shadowRoot?.querySelector('str-post') as { extraTags?: string };
    expect(after.extraTags).toBeUndefined();
    frame.remove();
  });

  it('the lists of the page load again once its form published, not while it waits (#1114)', async () => {
    registerManifest(media);
    const list: RenderComponent = { ...button, type: 'StrFeed', tagName: () => 'test-list' };
    const frame = document.createElement('str-compose-linked') as StrComposeLinked;
    const render = document.createElement('str-render') as StrRender;
    render.components = (type) => (type === 'StrFeed' ? list : button);
    render.spec = {
      root: 'page',
      elements: {
        page: { type: 'StrButton', props: {}, children: ['posts', 'add'] },
        posts: { type: 'StrFeed', props: {} },
        add: spec.elements.add,
      },
    } as unknown as Spec;
    render.host = { mode: 'view', event: { address, links: [address] } };
    frame.append(render);
    document.body.append(frame);
    await settle(frame, render);
    const add = async (said: string) => {
      await frame.open({ manifest: 'linked-media-v1', link: address, pages: [] });
      await settle(frame);
      frame.shadowRoot?.querySelector('str-post')?.dispatchEvent(new CustomEvent(said));
      await settle(frame);
      expect(frame.shadowRoot?.querySelector('str-dialog')?.hasAttribute('open')).toBe(false);
    };
    loads = 0;
    await add('str-post-queued');
    expect(loads).toBe(0);
    await add('str-post-published');
    expect(loads).toBe(1);
    frame.remove();
  });

  it('draws no "Add" while the page itself is composed: there is nothing to link yet (#934)', async () => {
    const render = document.createElement('str-render') as StrRender;
    render.components = (type) => (type === 'StrButton' ? button : undefined);
    render.spec = spec;
    document.body.append(render);
    await settle(render);
    expect(render.shadowRoot?.querySelector('test-add')).toBeNull();
    render.host = { mode: 'view', event: { address, links: [address] } };
    await settle(render);
    expect(render.shadowRoot?.querySelector('test-add')).not.toBeNull();
    render.remove();
  });

  it('says the action failed on a post that isn’t viewed', async () => {
    const render = document.createElement('str-render') as StrRender;
    render.components = (type) => (type === 'StrButton' ? button : undefined);
    render.spec = spec;
    render.host = { mode: 'view' };
    document.body.append(render);
    await settle(render);
    render.shadowRoot?.querySelector<HTMLElement>('test-add')?.click();
    await settle(render);
    const errors = [...(render.shadowRoot?.querySelectorAll('.str-error') ?? [])];
    expect(errors.map((e) => e.textContent).join(' ')).toContain('/host/event');
    render.remove();
  });
});
