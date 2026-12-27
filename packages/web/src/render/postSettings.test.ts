// @vitest-environment happy-dom

import { AI_DRAFT_TAGS } from '@stufftr/core/nostr/aiDraft';
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { memoryStore } from '@stufftr/local';
import { addSpace } from '@stufftr/local/private';
import { afterEach, describe, expect, it } from 'vitest';
import { postPublishing, postSettings } from './postSettings';

afterEach(() => document.body.replaceChildren());

/** A post drawn by a page (`str-render`, in its shadow root) whose host names a group */
function postOnPage(space?: { id: string; name: string }) {
  const page = document.createElement('str-render') as HTMLElement & { host?: unknown };
  page.host = space ? { space } : {};
  document.body.append(page);
  const root = page.shadowRoot ?? page.attachShadow({ mode: 'open' });
  const post = document.createElement('div');
  post.className = 'post';
  const form = document.createElement('str-post');
  form.append(post);
  root.append(form);
  return post;
}

describe("a post's destination (#721)", () => {
  it("defaults to the page's group when that space is open here", () => {
    const stop = addSpace({ id: 'g1', name: 'Prague punks', store: memoryStore() });
    expect(postPublishing(postOnPage({ id: 'g1', name: 'Prague punks' }))?.space).toBe('g1');
    // Not open here: everyone
    expect(postPublishing(postOnPage({ id: 'g2', name: 'Brno jazz' }))?.space).toBeUndefined();
    expect(postPublishing(postOnPage())?.space).toBeUndefined();
    stop();
  });
});

describe('a post an AI filled in parts of (#509)', () => {
  it('is labelled, also in later versions', () => {
    const labelled = (props: object) =>
      postSettings(Object.assign(document.createElement('str-post'), props)).aiDraft;
    const event = { id: '1', kind: 30818, pubkey: 'a', content: '', created_at: 1, sig: '' };
    expect(labelled({ mode: 'create' })).toBeUndefined();
    expect(labelled({ mode: 'create', aiDraft: true })).toBe(true);
    expect(labelled({ mode: 'edit', event: { ...event, tags: AI_DRAFT_TAGS } })).toBe(true);
    expect(labelled({ mode: 'edit', event: { ...event, tags: [] } })).toBeUndefined();
  });
});

describe("a post's manifest reference (#705)", () => {
  const address = `30078:${'a'.repeat(64)}:stufftr:gigs`;
  it('reads an naddr as the address, with a part placed inline', () => {
    const naddr = encodeNaddr(address) ?? '';
    expect(naddr.startsWith('naddr1')).toBe(true);
    expect(postSettings({ postType: naddr } as never).manifestRef).toBe(address);
    expect(postSettings({ postType: `${naddr}#addGig` } as never).manifestRef).toBe(
      `${address}#addGig`
    );
    expect(postSettings({ postType: 'gigs' } as never).manifestRef).toBeUndefined();
    expect(
      postSettings({ postType: `1:${'a'.repeat(64)}:x` } as never).manifestRef
    ).toBeUndefined();
  });
});
