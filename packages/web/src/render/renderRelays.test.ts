// @vitest-environment happy-dom

import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { relayAnswers, setManifestRelaysMode, setRelayAnswer } from '@stufftr/local/browser';
import type { PublishRequest } from '@stufftr/posts';
import type { RenderComponent } from '@stufftr/render/components';
import type { Spec } from '@stufftr/render/specTypes';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetched = vi.hoisted(() => vi.fn());
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: fetched,
}));

import './dashboardElement';
import './postElement';
import './renderElement';
import type { StrRender } from './renderElement';
import { groupKept } from './renderPersist';
import { lostLink } from './renderRelays';
import { markPlaced, siteRelays } from './siteRelays';

class TestFeed extends HTMLElement {
  relays?: string[];
}
customElements.define('test-feed', TestFeed);

const feed: RenderComponent = {
  type: 'StrFeed',
  tagName: () => 'test-feed',
  props: ['relays', 'tags'],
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

/** What `<str-relays-ask>` shows in a shadow root */
const askIn = (shadow: ShadowRoot | null | undefined) =>
  shadow?.querySelector('str-relays-ask')?.shadowRoot;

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
      const list = askIn(shadow)?.querySelector('str-tick-list') as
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

  it('are used as named when the reader allows them all', async () => {
    setManifestRelaysMode('allow');
    const { feed: element, asked } = await draw(spec());
    expect(element.relays).toEqual(['wss://a.example', 'wss://b.example']);
    expect(asked()).toEqual([]);
  });

  it('are asked about by default: a tick list; Remember connects the ticked, not the others', async () => {
    const { render, shadow, feed: element, asked } = await draw(spec());
    expect(element.relays).toBeUndefined();
    expect(asked()).toEqual(['wss://a.example', 'wss://b.example']);
    askIn(shadow)
      ?.querySelector('str-tick-list')
      ?.dispatchEvent(
        new CustomEvent('change', { detail: { id: 'wss://a.example', checked: true } })
      );
    await render.updateComplete;
    askIn(shadow)?.querySelector<HTMLButtonElement>('.ask > button')?.click();
    for (let i = 0; i < 4; i++) await render.updateComplete;
    expect(relayAnswers()).toEqual({ 'wss://a.example': 'connect', 'wss://b.example': 'dont' });
    expect(element.relays).toContain('wss://a.example');
    expect(element.relays).not.toContain('wss://b.example');
    expect(asked()).toEqual([]);
  });

  it('aren’t asked about when the site lists them; what a spec lists never counts (decision on #705)', async () => {
    // The site's element, one a spec placed in it (its `relays` come from the spec), and the page
    const inside = async (site: string[] | undefined, spread: string[]) => {
      const outer = Object.assign(document.createElement('div'), { relays: site });
      const inner = Object.assign(document.createElement('div'), { relays: spread });
      markPlaced(inner);
      outer.attachShadow({ mode: 'open' }).append(inner);
      document.body.append(outer);
      const { render, shadow, asked } = await draw(spec());
      inner.append(render);
      render.requestUpdate();
      for (let i = 0; i < 4; i++) await render.updateComplete;
      const element = shadow.querySelector('test-feed') as TestFeed;
      return { relays: element.relays ?? [], asked: asked() };
    };
    const both = ['wss://a.example', 'wss://b.example'];
    const own = await inside(['wss://a.example/'], both);
    expect(own.relays).toContain('wss://a.example');
    expect(own.relays).not.toContain('wss://b.example');
    expect(own.asked).toEqual(['wss://b.example']);
    expect(await inside(undefined, both)).toEqual({ relays: [], asked: both });
  });

  it('those a spec lists on what it places don’t count for the page inside it', async () => {
    const { feed: element } = await draw(spec(), () => undefined);
    // As a `StrDashboard` a spec placed: the renderer marked it, though it has `relays`
    expect(siteRelays(element)).toEqual([]);
    const inner = Object.assign(document.createElement('div'), { relays: ['wss://a.example'] });
    element.append(inner);
    expect(siteRelays(inner)).toEqual([]);
  });

  it('a page’s false: not used and nothing asked; the element’s attribute wins', async () => {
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

describe('what the page keeps (Jan’s decision on #705)', () => {
  it('never goes to a page’s relays when a group shares it', () => {
    expect(groupKept({ '/topics': 'private', '/note': 'device', '/plan': 'community' })).toEqual([
      '/plan',
    ]);
    expect(groupKept(undefined)).toEqual([]);
  });

  it('goes to those allowed: a feed of the reader’s topics asks about and reads the page’s relay', async () => {
    setRelayAnswer('wss://a.example', 'connect');
    const page = {
      root: 'feed',
      state: { topics: ['bitcoin'] },
      elements: {
        feed: {
          type: 'StrFeed',
          props: {
            relays: ['wss://a.example', 'wss://b.example'],
            tags: { t: { $state: '/topics' } },
          },
          children: [],
        },
      },
    } as unknown as Spec;
    const kept = await draw(page, (render) => {
      render.persist = { '/topics': 'device' };
    });
    expect(kept.feed.relays).toContain('wss://a.example');
    expect(kept.asked()).toEqual(['wss://b.example']);
    const shared = await draw(page, (render) => {
      render.persist = { '/topics': 'community' };
    });
    expect(shared.feed.relays).not.toContain('wss://a.example');
    expect(shared.asked()).toEqual([]);
  });
});

describe('the relays a link names (Jan’s decision on #705)', () => {
  const link = encodeNaddr(`30078:${'a'.repeat(64)}:stufftr:far`, ['wss://far.example']) ?? '';
  const settle = async (el: { updateComplete: Promise<unknown> }) => {
    for (let i = 0; i < 6; i++) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await el.updateComplete;
    }
  };
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
    fetched.mockReset();
  });

  it.each([
    ['str-dashboard', { src: link }],
    ['str-post', { mode: 'compose', postType: link }],
    ['str-post', { mode: 'compose', postType: `${link}#post` }],
    ['str-post', { mode: 'view', address: link }],
  ] as const)('<%s>: not found, it asks about them; allowed, it reads them', async (tag, props) => {
    fetched.mockResolvedValue([]);
    const el = Object.assign(document.createElement(tag), props);
    document.body.append(el);
    await vi.waitFor(async () => {
      await settle(el);
      expect(askIn(el.shadowRoot)?.querySelector('str-tick-list')).toBeTruthy();
    });
    const asked = () => fetched.mock.calls.flatMap(([, relays]) => relays ?? []);
    expect(asked()).not.toContain('wss://far.example');
    setRelayAnswer('wss://far.example', 'connect');
    await vi.waitFor(() => expect(asked()).toContain('wss://far.example'));
    await settle(el);
    // Answered: not asked again, though it isn't there either
    expect(askIn(el.shadowRoot)?.querySelector('str-tick-list')).toBeFalsy();
  });
});

describe('a post type’s link that wasn’t found', () => {
  it('is asked about; one that is there but can’t be drawn isn’t', () => {
    const loaded = (code: string) => ({ issues: [{ code }] }) as never;
    expect(lostLink('naddr1x', undefined)).toBe('naddr1x');
    expect(lostLink('naddr1x', loaded('not-found'))).toBe('naddr1x');
    expect(lostLink('naddr1x', loaded('schema'))).toBeUndefined();
    expect(lostLink({ id: 'an event' }, undefined)).toBeUndefined();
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
    expect(await publishedWith()).toBeUndefined();
    setManifestRelaysMode('allow');
    expect(await publishedWith()).toEqual(['wss://a.example']);
    expect(await publishedWith(false)).toBeUndefined();
  });
});
