// @vitest-environment happy-dom
import type { Spec } from '@json-render/core';
import { registerManifest } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import type { RenderComponent } from '../components';
import './composeLinked';
import type { StrComposeLinked } from './composeLinked';
import './renderElement';
import type { StrRender } from './renderElement';

customElements.define('test-add', class extends HTMLElement {});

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
        press: { action: 'composeLinked', params: { manifest: 'linked-media-v1', field: 'event' } },
      },
    },
  },
} as unknown as Spec;

const address = '31923:abc:gig';

async function settle(...elements: Array<{ updateComplete: Promise<unknown> }>): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const el of elements) await el.updateComplete;
  }
}

describe('composeLinked in <str-compose-linked>', () => {
  it("opens the post type's composer, its field linking the viewed post", async () => {
    registerManifest(media);
    const frame = document.createElement('str-compose-linked') as StrComposeLinked;
    const render = document.createElement('str-render') as StrRender;
    render.components = (type) => (type === 'StrButton' ? button : undefined);
    render.spec = spec;
    render.host = { mode: 'view', event: { address, links: [address] } };
    frame.append(render);
    document.body.append(frame);
    await settle(frame, render);

    render.shadowRoot?.querySelector<HTMLElement>('test-add')?.click();
    await settle(frame, render);

    const dialog = frame.shadowRoot?.querySelector('str-dialog');
    expect(dialog?.hasAttribute('open')).toBe(true);
    expect(dialog?.getAttribute('heading')).toBe('Add: Photo');
    const composer = frame.shadowRoot?.querySelector('str-post-composer') as
      | (HTMLElement & { manifest?: NostrPostManifest; prefill?: Record<string, unknown> })
      | null;
    expect(composer?.manifest?.id).toBe('linked-media-v1');
    expect(composer?.prefill).toEqual({ event: [address] });
    frame.remove();
  });

  it('says the action failed on a post that isn’t viewed', async () => {
    const render = document.createElement('str-render') as StrRender;
    render.components = (type) => (type === 'StrButton' ? button : undefined);
    render.spec = spec;
    document.body.append(render);
    await settle(render);
    render.shadowRoot?.querySelector<HTMLElement>('test-add')?.click();
    await settle(render);
    const errors = [...(render.shadowRoot?.querySelectorAll('.str-error') ?? [])];
    expect(errors.map((e) => e.textContent).join(' ')).toContain('/host/event');
    render.remove();
  });
});
