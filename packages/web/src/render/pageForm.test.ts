// @vitest-environment happy-dom

/** A form on a page (#799): a `StrPost` placed by a page composes, the page's lists load again */

import { registryLookup } from '@stufftr/render/registry';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './dashboardElement';
import type { StrDashboard } from './dashboardElement';
import { setDefaultLookup } from './lookup';
import './postElement';
import type { StrDialogButton } from '@stufftr/ui/web/dialog-button';
import type { StrPost } from './postElement';
import { POST_PUBLISHED_EVENT } from './postEvents';
import { postPublishing } from './postSettings';
import type { StrRender } from './renderElement';
import '../components';

/** Stands in for a list */
class FakeList extends HTMLElement {
  refresh = vi.fn();
}
customElements.define('fake-list', FakeList);
setDefaultLookup((type) => {
  const found = registryLookup(type);
  if (type !== 'StrFeed' || !found) return found;
  const { load: _load, ...rest } = found;
  return { ...rest, tagName: () => 'fake-list' };
});

afterEach(() => document.body.replaceChildren());

const address = `30023:${'a'.repeat(64)}:x`;
const SRC = `30078:${'b'.repeat(64)}:stufftr:notes`;
const page = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'notes',
  version: '1.0.0',
  metadata: { name: 'Notes' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: {
            type: 'StrSection',
            props: {},
            children: ['form', 'typed', 'shown', 'list', 'add'],
          },
          form: { type: 'StrPost', props: { title: 'Add a note' }, children: ['text'] },
          text: {
            type: 'StrTextarea',
            props: {
              label: 'Text',
              type: 'string',
              required: true,
              mapTo: [{ kind: 1, target: 'content' }],
            },
            children: [],
          },
          typed: { type: 'StrPost', props: { postType: 'some-type' }, children: [] },
          shown: { type: 'StrPost', props: { address }, children: [] },
          add: { type: 'StrDialogButton', props: { label: 'Add' }, children: ['behind'] },
          behind: { type: 'StrPost', props: {}, children: ['more'] },
          more: {
            type: 'StrText',
            props: { label: 'More', type: 'string', mapTo: [{ kind: 1, target: 'content' }] },
            children: [],
          },
          list: { type: 'StrFeed', props: { kinds: [1] }, children: [] },
        },
      },
    },
  ],
};

async function drawn(host: Record<string, unknown> = {}, src = '') {
  const el = document.createElement('str-dashboard') as StrDashboard;
  el.manifest = page;
  el.src = src;
  el.host = { signedIn: true, ...host };
  document.body.append(el);
  const render = () => el.shadowRoot?.querySelector('str-render') as StrRender | undefined;
  await vi.waitFor(() => expect(render()?._elements.size).toBeGreaterThan(3));
  const at = (id: string) => render()?._elements.get(`/page/${id}`) as StrPost;
  return { at };
}

describe('a form on a page (#799)', () => {
  it('composes a StrPost without address; one with it stays shown', async () => {
    const { at } = await drawn();
    expect(at('form').mode).toBe('compose');
    expect(at('typed').mode).toBe('compose');
    expect(at('shown').mode).toBe('view');
    expect(at('list')).toBeInstanceOf(FakeList);
  });

  it('gives the page’s lists its forms, to draw their posts with', async () => {
    const { at } = await drawn();
    const { envelope } = at('list') as unknown as { envelope: { id: string }[] };
    expect(envelope.map(({ id }) => id)).toEqual(['notes#form', 'notes#behind']);
  });

  it('draws the post type inline in the page, with its fields and the page’s context', async () => {
    const { at } = await drawn();
    const form = at('form');
    await vi.waitFor(() =>
      expect(
        form.shadowRoot?.querySelector('str-render')?.shadowRoot?.querySelector('str-field-frame')
      ).toBeTruthy()
    );
    const render = form.shadowRoot?.querySelector('str-render') as StrRender;
    expect(render.post?.fields.map((field) => field.id)).toEqual(['text']);
    expect(render.runtime?.state().host).toMatchObject({ mode: 'compose', signedIn: true });
  });

  it('names a published page’s form as its part', async () => {
    const { at } = await drawn({}, SRC);
    const form = at('form');
    await vi.waitFor(() => expect(form.postType).toBeTruthy());
    const inner = await vi.waitFor(() => {
      const found = form.shadowRoot
        ?.querySelector('str-render')
        ?.shadowRoot?.querySelector('str-post');
      expect(found).toBeTruthy();
      return found as StrPost;
    });
    expect(postPublishing(inner)?.postType).toBe(`${SRC}#form`);
  });

  it('shows them on the page of an event', async () => {
    const { at } = await drawn({ event: { address } });
    expect(at('form').mode).toBe('view');
    expect(at('typed').mode).toBe('view');
  });

  it('loads the lists again after a post is published, not the one it came from', async () => {
    const { at } = await drawn();
    const list = at('list') as unknown as FakeList;
    const published = () =>
      new CustomEvent(POST_PUBLISHED_EVENT, { bubbles: true, composed: true, detail: {} });
    list.dispatchEvent(published());
    expect(list.refresh).not.toHaveBeenCalled();
    at('form').dispatchEvent(published());
    expect(list.refresh).toHaveBeenCalledTimes(1);
  });

  it('closes the dialog its form published from, says so and empties the form (#930)', async () => {
    const { at } = await drawn();
    const button = at('add') as unknown as StrDialogButton;
    const inner = await vi.waitFor(() => {
      const found = at('add/behind')
        ?.shadowRoot?.querySelector('str-render')
        ?.shadowRoot?.querySelector('str-post');
      expect(found).toBeTruthy();
      return found as StrPost;
    });
    const render = at('add/behind').shadowRoot?.querySelector('str-render') as StrRender;
    const text = () => (render.runtime?.state().post as { more?: string } | undefined)?.more;
    button.open();
    render.runtime?.set('/post/more', 'typed');
    button.close();
    button.open();
    expect(text()).toBe('typed');
    inner._status = { state: 'published' };
    inner.dispatchEvent(
      new CustomEvent(POST_PUBLISHED_EVENT, { bubbles: true, composed: true, detail: {} })
    );
    await button.updateComplete;
    expect(button._dialog?.open).toBe(false);
    expect(button.shadowRoot?.querySelector('[role=status]')?.textContent).toBe('Published.');
    expect(text()).toBeFalsy();
  });
});
