// @vitest-environment happy-dom

import { relayAnswers, setManifestRelaysMode } from '@stufftr/local/browser';
import type { PublishRequest } from '@stufftr/posts';
import type { RenderComponent } from '@stufftr/render/components';
import type { Spec } from '@stufftr/render/specTypes';
import { afterEach, describe, expect, it } from 'vitest';
import './renderElement';
import type { StrRender } from './renderElement';

class TestFeed extends HTMLElement {
  relays?: string[];
}
customElements.define('test-feed', TestFeed);

const feed: RenderComponent = {
  type: 'StrFeed',
  tagName: () => 'test-feed',
  props: ['relays'],
  slots: [],
  events: {},
};

const spec = (manifestRelays?: boolean) =>
  ({
    root: 'feed',
    elements: {
      feed: {
        type: 'StrFeed',
        props: {
          relays: ['wss://a.example', 'wss://b.example'],
          ...(manifestRelays === undefined ? {} : { manifestRelays }),
        },
        children: [],
      },
    },
  }) as unknown as Spec;

async function draw(page: Spec, setUp?: (render: StrRender) => void) {
  const render = document.createElement('str-render') as StrRender;
  render.components = (type) => (type === 'StrFeed' ? feed : undefined);
  render.spec = page;
  setUp?.(render);
  document.body.append(render);
  for (let i = 0; i < 4; i++) await render.updateComplete;
  const shadow = render.shadowRoot as ShadowRoot;
  return {
    render,
    shadow,
    feed: shadow.querySelector('test-feed') as TestFeed,
    asked: () => {
      const list = shadow.querySelector('str-tick-list') as
        | (HTMLElement & { items: Array<{ id: string }> })
        | null;
      return (list?.items ?? []).map((item) => item.id);
    },
  };
}

describe('relays a page names, in <str-render> (#705)', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
  });

  it('are used as named by default', async () => {
    const { feed: element, asked } = await draw(spec());
    expect(element.relays).toEqual(['wss://a.example', 'wss://b.example']);
    expect(asked()).toEqual([]);
  });

  it('with the device set to ask: a tick list; Remember connects the ticked, not the others', async () => {
    setManifestRelaysMode('ask');
    const { render, shadow, feed: element, asked } = await draw(spec());
    expect(element.relays).toBeUndefined();
    expect(asked()).toEqual(['wss://a.example', 'wss://b.example']);
    shadow
      .querySelector('str-tick-list')
      ?.dispatchEvent(
        new CustomEvent('change', { detail: { id: 'wss://a.example', checked: true } })
      );
    await render.updateComplete;
    shadow.querySelector<HTMLButtonElement>('.relays-ask > button')?.click();
    for (let i = 0; i < 4; i++) await render.updateComplete;
    expect(relayAnswers()).toEqual({ 'wss://a.example': 'connect', 'wss://b.example': 'dont' });
    expect(element.relays).toContain('wss://a.example');
    expect(element.relays).not.toContain('wss://b.example');
    expect(asked()).toEqual([]);
  });

  it('a page’s false: not used and nothing asked; the element’s attribute wins', async () => {
    setManifestRelaysMode('ask');
    const off = await draw(spec(false));
    expect(off.feed.relays).toBeUndefined();
    expect(off.asked()).toEqual([]);
    const on = await draw(spec(false), (render) => render.setAttribute('manifest-relays', 'true'));
    expect(on.asked()).toEqual(['wss://a.example', 'wss://b.example']);
    const host = await draw(spec(), (render) => {
      render.host = { manifestRelays: false } as never;
    });
    expect(host.asked()).toEqual([]);
  });
});

describe('relays a field names, while publishing (review 6482859972)', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
  });

  /** The relays the field's actions get */
  async function publishedWith(manifestRelays?: boolean): Promise<unknown> {
    const relays = ['ws://127.0.0.1:8080', 'wss://a.example'];
    const requests: PublishRequest[] = [];
    const render = document.createElement('str-render') as StrRender;
    render.components = () => undefined;
    render.manifestRelays = manifestRelays;
    render.spec = {
      root: 'post',
      elements: { post: { type: 'StrPost', props: {}, children: [] } },
    };
    render.post = {
      id: 'm',
      version: '1',
      fields: [{ id: 'lists', type: 'string[]', uiPlugin: 'list', input: { relays }, mapTo: [] }],
    } as never;
    render.publisher = async (request) => {
      requests.push(request);
      return { events: [], afterPublishErrors: [] };
    };
    document.body.append(render);
    await render.updateComplete;
    await render.runtime?.execute({ action: 'publish' });
    return requests[0]?.post.fields[0]?.input?.relays;
  }

  it('are those the page may use', async () => {
    expect(await publishedWith()).toEqual(['wss://a.example']);
    expect(await publishedWith(false)).toBeUndefined();
    setManifestRelaysMode('ask');
    expect(await publishedWith()).toBeUndefined();
  });
});
