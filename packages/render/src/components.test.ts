import { describe, expect, it } from 'vitest';
import { elementProperties, type RenderComponent } from './components';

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
});
