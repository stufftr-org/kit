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
});
