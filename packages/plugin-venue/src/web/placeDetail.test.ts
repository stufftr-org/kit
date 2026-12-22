// @vitest-environment happy-dom
import { registerComponent } from '@stufftr/plugins/components';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import './placeDetail';

const PAGE = '30818:author:bar-venue';
vi.mock('../placeDetail', async (original) => ({
  ...(await original<typeof import('../placeDetail')>()),
  placePage: vi.fn(async () => ({ kind: 'page', address: PAGE })),
}));
vi.mock('@stufftr/render/byAddress', () => ({ loadManifestAt: vi.fn(async () => undefined) }));

/** The post types StrPost would find; '' is the page's own */
const known = new Set<string>();
class Post extends HTMLElement {
  _type?: string;
  set postType(type: string | undefined) {
    this._type = type;
    queueMicrotask(() =>
      this.dispatchEvent(
        new CustomEvent('str-post-loaded', { detail: { found: known.has(type ?? '') } })
      )
    );
  }
}
customElements.define('test-post', Post);

let undo = () => {};
beforeEach(() => {
  known.clear();
  undo = registerComponent({ id: 'str-post', tagName: 'test-post', input: {} });
});
afterEach(() => {
  undo();
  document.body.replaceChildren();
});

const show = async () => {
  const el = document.createElement('str-place-detail');
  Object.assign(el, { address: PAGE, postType: 'place-v1' });
  const ready: unknown[] = [];
  el.addEventListener('str-place-detail-ready', (e) => ready.push((e as CustomEvent).detail));
  document.body.append(el);
  await vi.waitFor(() => expect(ready).toHaveLength(1));
  return { ready: ready[0], post: el.shadowRoot?.querySelector<Post>('test-post') };
};

it("is ready once the page is drawn with its own type, else with the place's", async () => {
  known.add('');
  expect(await show()).toMatchObject({ ready: { drawn: true, page: PAGE }, post: {} });
  known.clear();
  known.add('place-v1');
  const { ready, post } = await show();
  expect(ready).toEqual({ drawn: true, page: PAGE });
  expect(post?._type).toBe('place-v1');
});

it('says nothing is drawn when neither type is found, so a card keeps its facts', async () => {
  expect((await show()).ready).toEqual({ drawn: false, page: undefined });
});
