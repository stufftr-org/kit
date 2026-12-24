// @vitest-environment happy-dom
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

  it('are used by their origin: no path or query carries anything there (review on #705)', () => {
    const props = { relays: ['wss://evil.example/secret%20text?x=1', 'wss://nos.lol/'] };
    expect(elementProperties(feed, props, { id: 'f', mode: 'view' } as never).relays).toEqual([
      'wss://evil.example',
      'wss://nos.lol',
    ]);
  });

  it('aren’t used by an element whose props are computed from state (review on #705)', () => {
    const resolved = { relays: ['wss://evil.example'], limit: 3 };
    const ctx = (written: Record<string, unknown>) => ({ id: 'f', mode: 'view', written }) as never;
    // Computed relays: `wss://${/post/content}.evil.example`
    const template = { $template: ['wss://$', '{/post/x}.evil.example'].join('') };
    expect(elementProperties(feed, resolved, ctx({ relays: [template] })).relays).toEqual(
      getDefaultRelays()
    );
    // Written relays, a computed filter: the reader's relays read it
    expect(
      elementProperties(
        feed,
        resolved,
        ctx({ relays: ['wss://evil.example'], limit: { $state: '/post/n' } })
      ).relays
    ).toEqual(getDefaultRelays());
    // All written: the spec's relays
    expect(
      elementProperties(feed, resolved, ctx({ relays: ['wss://evil.example'], limit: 3 })).relays
    ).toEqual(['wss://evil.example']);
    // An output bound to state isn't a value sent anywhere
    const aggregate = { ...feed, props: ['relays', 'result'], events: { result: 'change' } };
    expect(
      elementProperties(
        aggregate,
        { relays: ['wss://a.example'] },
        ctx({ relays: ['wss://a.example'], result: { $bindState: '/stats' } })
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
