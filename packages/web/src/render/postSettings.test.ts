// @vitest-environment happy-dom

import { memoryStore } from '@stufftr/local';
import { addSpace } from '@stufftr/local/private';
import { afterEach, describe, expect, it } from 'vitest';
import { postPublishing } from './postSettings';

afterEach(() => document.body.replaceChildren());

/** A post drawn by a page (`str-render`, in its shadow root) whose host names a group */
function postOnPage(space?: { id: string; name: string }) {
  const page = document.createElement('str-render') as HTMLElement & { host?: unknown };
  page.host = space ? { space } : {};
  document.body.append(page);
  const root = page.shadowRoot ?? page.attachShadow({ mode: 'open' });
  const post = document.createElement('div');
  post.className = 'post';
  const form = document.createElement('str-post-form');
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
