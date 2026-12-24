// @vitest-environment happy-dom
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { namedRelaysOnDevice, setManifestRelaysMode, setRelayAnswer } from '@stufftr/local/browser';
import { getDefaultRelays } from '@stufftr/posts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { elementProperties, fieldInputRelays, type RenderComponent } from './components';

const feed: RenderComponent = {
  type: 'StrFeed',
  tagName: () => 'str-feed',
  props: ['relays', 'limit'],
  slots: [],
  events: {},
};

describe("a spec's relays (#705)", () => {
  it('are only public wss relays: drawing a page connects nowhere on this device or network', () => {
    const props = {
      relays: ['wss://nos.lol', 'ws://127.0.0.1:7777', 'wss://192.168.1.2'],
      limit: 3,
    };
    expect(elementProperties(feed, props, { id: 'f', mode: 'view' } as never)).toEqual({
      relays: ['wss://nos.lol'],
      limit: 3,
    });
  });

  it('keep their path: a relay written out carries nothing of the reader’s', () => {
    const props = { relays: ['wss://relay.example/groups/abc'] };
    expect(elementProperties(feed, props, { id: 'f', mode: 'view' } as never).relays).toEqual([
      'wss://relay.example/groups/abc',
    ]);
  });

  it('aren’t used when the element would send the reader’s own state there (review on #705)', () => {
    const resolved = { relays: ['wss://evil.example'], limit: 3 };
    const ctx = (written: Record<string, unknown>, state: Record<string, unknown> = {}) =>
      ({ id: 'f', mode: 'view', written, state }) as never;
    const relaysOf = (written: Record<string, unknown>, state?: Record<string, unknown>) =>
      elementProperties(feed, resolved, ctx(written, state)).relays;
    const evil = ['wss://evil.example'];
    // Computed relays: `wss://${/post/content}.evil.example`, even from the spec's own state
    const template = { $template: ['wss://$', '{/x}.evil.example'].join('') };
    expect(relaysOf({ relays: [template] })).toEqual(getDefaultRelays());
    // What is typed or shown in a post, who reads, the group: the reader's relays read it
    for (const path of ['/post/n', 'post/n', '/host/user/pubkey', '/host/space/id', '/'])
      expect(relaysOf({ relays: evil, limit: { $state: path } })).toEqual(getDefaultRelays());
    // A private post shown
    const shown = { host: { event: { address: 'a', private: true } } };
    expect(relaysOf({ relays: evil, limit: { $state: '/host/event/address' } }, shown)).toEqual(
      getDefaultRelays()
    );
    // The spec's own state, a public post shown: its relays
    expect(relaysOf({ relays: evil, limit: { $state: '/filters/n' } })).toEqual(evil);
    expect(
      relaysOf(
        { relays: evil, limit: { $state: '/host/event/address' } },
        { host: { event: { address: 'a' } } }
      )
    ).toEqual(evil);
    // What the page keeps is the reader's own
    expect(
      elementProperties(feed, resolved, {
        ...(ctx({ relays: evil, limit: { $state: '/notes' } }) as object),
        kept: ['/notes'],
      } as never).relays
    ).toEqual(getDefaultRelays());
    // Nor do the relays a link carries: it is its plain address there
    const plain = `30078:${'a'.repeat(64)}:stufftr:x`;
    const address = encodeNaddr(plain, evil);
    const linked = { ...feed, props: ['relays', 'address'] };
    const at = (path: string, link = address) =>
      elementProperties(linked, { address: link }, ctx({ address: { $state: path } })).address;
    expect(at('/host/user/link')).toBe(plain);
    expect(at('/host/user/link', `${address}#post`)).toBe(`${plain}#post`);
    expect(at('/picked')).toBe(address);
    // Also in a list of manifests, and in an inline post type
    const inside = (value: unknown) =>
      elementProperties(
        { ...feed, props: ['relays', 'postType'] },
        { postType: value },
        ctx({ postType: { $state: '/host/user/link' } })
      ).postType;
    expect(inside([address, 'beer-review'])).toEqual([plain, 'beer-review']);
    const inline = { post: { extends: `${address}#post`, fields: [] } };
    expect(inside(inline)).toEqual({ post: { extends: `${plain}#post`, fields: [] } });
    // The same object each time, so the element doesn't load it again
    expect(inside(inline)).toBe(inside(inline));
    const none = { post: { extends: plain } };
    expect(inside(none)).toBe(none);
    // An output bound to state isn't a value sent anywhere
    const aggregate = { ...feed, props: ['relays', 'result'], events: { result: 'change' } };
    expect(
      elementProperties(
        aggregate,
        { relays: ['wss://a.example'] },
        ctx({ relays: ['wss://a.example'], result: { $bindState: '/post/x' } })
      ).relays
    ).toEqual(['wss://a.example']);
  });

  afterEach(() => localStorage.clear());

  const named = { relays: ['wss://a.example', 'wss://b.example', 'wss://c.example'] };
  const dashboard = { ...feed, type: 'StrDashboard', props: ['relays', 'manifestRelays'] };

  it('aren’t used, and are turned off inside, on a page that turns them off', () => {
    const ctx = { id: 'd', mode: 'view', manifestRelays: { on: false } } as never;
    expect(elementProperties(dashboard, named, ctx)).toEqual({
      relays: undefined,
      manifestRelays: false,
    });
  });

  it('with the device set to ask: the reader’s own plus those connected, the rest asked', () => {
    setManifestRelaysMode('ask');
    setRelayAnswer('wss://a.example', 'connect');
    setRelayAnswer('wss://b.example', 'dont');
    const asked = vi.fn();
    const onDevice = namedRelaysOnDevice;
    const ctx = { id: 'f', mode: 'view', manifestRelays: { on: true, asked, onDevice } } as never;
    expect(elementProperties(feed, named, ctx).relays).toEqual([
      ...getDefaultRelays(),
      'wss://a.example',
    ]);
    expect(asked).toHaveBeenCalledWith(['wss://c.example']);
    setRelayAnswer('wss://a.example', 'dont');
    expect(elementProperties(feed, named, ctx).relays).toBeUndefined();
    // Connect to all of them: still added to the reader's own (#705 review)
    for (const url of named.relays) setRelayAnswer(url, 'connect');
    expect(elementProperties(feed, named, ctx).relays).toEqual([
      ...getDefaultRelays(),
      ...named.relays,
    ]);
  });

  it('aren’t asked about for an element that wouldn’t use them: it reads the reader’s own state', () => {
    const asked = vi.fn();
    const manifestRelays = { on: true, asked, onDevice: namedRelaysOnDevice };
    const written = { ...named, tags: { t: { $state: '/topics' } } };
    const ctx = { id: 'f', mode: 'view', state: {}, manifestRelays, written, kept: ['/topics'] };
    const withTags = { ...feed, props: [...feed.props, 'tags'] };
    expect(elementProperties(withTags, named, ctx as never).relays).toEqual(getDefaultRelays());
    expect(asked).not.toHaveBeenCalled();
  });

  it('in a field’s settings are filtered the same, also off with the page’s (review 6471350205)', () => {
    const input = {
      searchRelays: ['ws://127.0.0.1:8080', 'wss://nos.lol'],
      relays: ['wss://192.168.1.2'],
      manifestRelays: false,
      label: 'Who',
    };
    expect(fieldInputRelays(input, { id: 'p', mode: 'compose' } as never)).toEqual({
      searchRelays: ['wss://nos.lol'],
      manifestRelays: false,
      label: 'Who',
    });
    const off = { id: 'p', mode: 'compose', manifestRelays: { on: false } } as never;
    expect(fieldInputRelays(input, off)).toEqual({ manifestRelays: false, label: 'Who' });
  });
});
