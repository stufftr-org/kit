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
});
