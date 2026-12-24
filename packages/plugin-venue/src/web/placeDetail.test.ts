// @vitest-environment happy-dom
import { registerComponent } from '@stufftr/plugins/components';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import './placeDetail';

vi.mock('../placeDetail', async (original) => ({
  ...(await original<typeof import('../placeDetail')>()),
  placePage: async (venue: unknown) => ({ kind: 'draft', venue, event: draft }),
}));
const draft = { kind: 30818, content: '', tags: [['d', 'bar']], created_at: 1 };

const PAGE = '30818:author:bar-venue';

const post = { found: true, manifest: { fields: [] }, values: {} };
class Post extends HTMLElement {
  connectedCallback() {
    queueMicrotask(() => this.dispatchEvent(new CustomEvent('str-post-loaded', { detail: post })));
  }
}
customElements.define('test-post', Post);

let undo = () => {};
beforeEach(() => {
  post.found = true;
  undo = registerComponent({ id: 'str-post', tagName: 'test-post', input: {} });
});
afterEach(() => {
  undo();
  document.body.replaceChildren();
});

const show = async () => {
  const el = document.createElement('str-place-detail');
  Object.assign(el, { address: PAGE, postType: 'place-v1', facts: { hours: 'Mo' } });
  const ready: unknown[] = [];
  el.addEventListener('str-place-detail-ready', (e) => ready.push((e as CustomEvent).detail));
  document.body.append(el);
  await vi.waitFor(() => expect(ready).toHaveLength(1));
  return ready[0];
};

it('is ready once StrPost has drawn the page', async () => {
  expect(await show()).toEqual({ drawn: true, page: PAGE, missing: ['hours', 'website', 'phone'] });
});

it('says nothing is drawn when StrPost found nothing, so a card keeps its facts', async () => {
  post.found = false;
  expect(await show()).toEqual({ drawn: false, page: undefined, missing: [] });
});

it('tells StrPost when only a private post tells of the place, page or draft (#727)', async () => {
  for (const place of [{ address: PAGE }, { place: { name: 'Bar' } }]) {
    const el = document.createElement('str-place-detail');
    Object.assign(el, place, { isPrivate: true });
    const ready = new Promise((resolve) => el.addEventListener('str-place-detail-ready', resolve));
    document.body.append(el);
    await ready;
    expect(
      el.shadowRoot?.querySelector<Post & { isPrivate?: boolean }>('test-post')?.isPrivate
    ).toBe(true);
  }
});
