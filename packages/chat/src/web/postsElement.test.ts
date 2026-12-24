// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import './postsElement';

// A stand-in for the composer: only its restart matters here
vi.mock('@stufftr/web/post', () => {
  customElements.define(
    'str-post',
    class extends HTMLElement {
      restart() {}
    }
  );
  return {};
});

// Two chats' spaces: each starts when the test says, and tells its keys' listeners
const opened = vi.hoisted(() => {
  const make = (id: string) => {
    let start = () => {};
    const started = new Promise<{ success: true }>((resolve) => {
      start = () => resolve({ success: true });
    });
    const state = { id, readers: 0, told: new Set<() => void>(), start: () => start() };
    const space = {
      start: () => started,
      store: {
        query: async () => ({ success: true, data: [{ id: `post of ${id}`, kind: 1, tags: [] }] }),
        subscribe: () => {
          state.readers += 1;
          return () => {
            state.readers -= 1;
          };
        },
      },
      keys: {
        spaceId: () => state.id,
        subscribe: (listener: () => void) => {
          state.told.add(listener);
          return () => state.told.delete(listener);
        },
      },
    };
    return { state, space };
  };
  return { first: make('first'), second: make('second') };
});
vi.mock('../groupSpace', () => ({
  groupSpace: (_chat: unknown, conversation: 'first' | 'second') => opened[conversation].space,
}));
vi.mock('../browser/history', () => ({ groupRows: () => async () => () => ({}) }));

import type { StrChatPosts } from './postsElement';

describe('<str-chat-posts> (#691)', () => {
  it('starts its box again after publishing, so Publish doesn’t post it twice', async () => {
    const element = document.createElement('str-chat-posts') as StrChatPosts;
    document.body.append(element);
    element._status = 'open';
    await element.updateComplete;
    const box = element.shadowRoot?.querySelector('str-post') as HTMLElement & {
      restart: () => void;
    };
    const restart = vi.spyOn(box, 'restart').mockImplementation(() => {});
    box.dispatchEvent(new CustomEvent('str-post-published', { bubbles: true, composed: true }));
    expect(restart).toHaveBeenCalledOnce();
    element.remove();
  });

  it('speaks of the two of you in a one-to-one chat, of the group otherwise', async () => {
    const shown = async (members: string[], status: 'opening' | 'notOpen' | 'open') => {
      const element = document.createElement('str-chat-posts') as StrChatPosts;
      element.chat = { conversation: () => ({ members }) } as never;
      element.conversation = 'c';
      element._open = async () => {};
      document.body.append(element);
      element._status = status;
      await element.updateComplete;
      const text = element.shadowRoot?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      element.remove();
      return text;
    };
    expect(await shown(['a', 'b'], 'opening')).toContain('Opening your private posts');
    expect(await shown(['a', 'b'], 'notOpen')).toContain("This chat's private posts aren't open");
    expect(await shown(['a', 'b'], 'open')).toContain('Posts only the two of you can read.');
    expect(await shown(['a', 'b', 'c'], 'opening')).toContain('Opening the group');
    expect(await shown(['a', 'b', 'c'], 'notOpen')).toContain("This group isn't open");
  });

  it('shows only the chat last opened, follows its space’s id, and leaves nothing listening (review 6482859972)', async () => {
    const { first, second } = opened;
    const element = document.createElement('str-chat-posts') as StrChatPosts;
    element.chat = { pubkey: 'me', conversation: () => undefined } as never;
    element.conversation = 'first';
    document.body.append(element);
    await element.updateComplete;
    element.conversation = 'second';
    await element.updateComplete;
    second.state.start();
    await vi.waitFor(() => expect(element._status).toBe('open'));
    await vi.waitFor(() => expect(element._posts).toHaveLength(1));
    // The first one answers late
    first.state.start();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(element._space).toBe('second');
    expect(element._posts.map((e) => e.id)).toEqual(['post of second']);
    expect(first.state.readers).toBe(0);
    // The keys of a moved group arrive: its lasting id
    second.state.id = 'lasting';
    for (const tell of second.state.told) tell();
    expect(element._space).toBe('lasting');
    element.remove();
    expect([second.state.readers, second.state.told.size]).toEqual([0, 0]);
  });
});
