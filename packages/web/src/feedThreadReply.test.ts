// @vitest-environment happy-dom
import { render } from 'lit';
import { describe, expect, it } from 'vitest';
import { renderFeedThread } from './feedThread';
import './render/postElement';
import type { StrPostForm } from './render/postElement';
import type { SignedEvent } from './signer';

const root: SignedEvent = {
  id: 'a'.repeat(64),
  pubkey: 'b'.repeat(64),
  sig: 's',
  kind: 1,
  created_at: 1,
  content: 'hello',
  tags: [],
};

describe('a feed’s reply box (#698)', () => {
  it('is a StrPost composing a kind 1 comment to the event', () => {
    const host = document.createElement('div');
    const target = { replyToEventId: root.id, replyToPubkey: root.pubkey, rootEventId: root.id };
    render(
      renderFeedThread(
        { root, replies: [], reactions: [] } as never,
        {
          activeReplyTarget: target,
          sendComment: 'Send',
          displayName: () => '',
          renderEventActions: () => document.createElement('span') as never,
          onCommentPublished: () => undefined,
        } as never
      ),
      host
    );
    const form = host.querySelector('.reply-composer str-post-form') as StrPostForm;
    expect(form.mode).toBe('compose');
    expect(form.postType).toBe('kind1-standard-post');
    expect(form.replyTo).toEqual(target);
    expect(form.messages).toEqual({ publish: 'Send' });
    expect(form.schedule).toBe(false);
  });
});
