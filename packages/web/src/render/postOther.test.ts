// @vitest-environment happy-dom
/** A composer given a manifest, or another post type's event, as JSON or a file (#942) */

import { registerManifestAt } from '@stufftr/manifest/lookup';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { afterEach, expect, it, vi } from 'vitest';
import * as editor from './manifestEditor';
import './postElement';
import '../builtInFields';
import './renderLoaders';
import type { StrPost } from './postElement';
import { type OutboxPost, saveDraftOf } from './postOutbox';
import { drawingRender, postValuesOf } from './postsAround';

const pubkey = 'b'.repeat(64);
const address = `30078:${pubkey}:stufftr:venue-review`;
const stop = registerManifestAt(address, reviewManifest);
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** A composer that starts as JSON, and the post it draws */
async function composer() {
  const post = document.createElement('str-post') as StrPost;
  post.startsAsJson = true;
  document.body.append(post);
  const inner = () =>
    (drawingRender(post) as HTMLElement | undefined)?.shadowRoot?.querySelector('str-post') as
      | StrPost
      | undefined;
  const text = () => inner()?.shadowRoot?.querySelector('textarea') as HTMLTextAreaElement;
  await vi.waitFor(() => expect(text()).toBeTruthy(), { timeout: 5000 });
  const paste = (value: string) => {
    text().value = value;
    text().dispatchEvent(new Event('input'));
  };
  return { post, inner, paste };
}

it('opens a manifest in its editor, also inside an AI’s answer', async () => {
  const { post, paste } = await composer();
  paste(`Here is your page:\n\`\`\`json\n${JSON.stringify(reviewManifest)}\n\`\`\`\nEnjoy!`);
  await vi.waitFor(() => expect(post.jsonCodec).toBeDefined(), { timeout: 5000 });
  expect(post.jsonCodec?.toJson(post.values ?? {})).toMatchObject({ id: reviewManifest.id });
  expect(post.startsAsJson).toBe(false);
});

it('takes a file as if it were pasted', async () => {
  const { post, inner } = await composer();
  const zone = inner()?.shadowRoot?.querySelector('str-drop-zone');
  const file = new File([JSON.stringify(reviewManifest)], 'page.json');
  zone?.dispatchEvent(new CustomEvent('files', { detail: [file] }));
  await vi.waitFor(() => expect(post.jsonCodec).toBeDefined(), { timeout: 5000 });
});

it('opens an event in the post type it names', async () => {
  const { post, paste } = await composer();
  const tags = [
    ['d', 'r1'],
    ['a', address],
  ];
  paste(JSON.stringify({ kind: 30078, tags, content: '{"rating":4,"text":"Good beer"}' }));
  await vi.waitFor(
    () => {
      expect(post.postType).toBe(address);
      expect(postValuesOf(drawingRender(post))).toMatchObject({ rating: 4 });
    },
    { timeout: 5000 }
  );
});

it('keeps values and unfinished JSON in the form it has', async () => {
  const { post, inner, paste } = await composer();
  paste('{"text": "hello"');
  expect(inner()?._jsonProblem).toContain('Not a JSON object');
  paste('{"text": "hello", "body": []}');
  expect(post.postType).toBeUndefined();
  expect(inner()?._jsonProblem).toContain('body');
  stop();
});

it('never saves or publishes JSON that isn’t in the form (#998)', async () => {
  const { inner, paste } = await composer();
  const post = inner() as StrPost;
  const saved = () => saveDraftOf(post as unknown as OutboxPost);
  paste('{"text": "hello"');
  expect(await saved()).toMatchObject({ state: 'refused' });
  paste('{"id": "page", "body": [{"root": "a"}]}');
  await vi.waitFor(() => expect(post._jsonProblem).toContain('"spec"'));
  expect(await saved()).toMatchObject({ state: 'refused' });
  // The editor's code can't be loaded: the text stays, and it says so
  vi.spyOn(editor, 'editManifest').mockRejectedValue(new Error('Failed to fetch'));
  paste(JSON.stringify(reviewManifest));
  expect(await saved()).toMatchObject({ message: post._m.jsonOpening });
  await vi.waitFor(() => expect(post._jsonProblem).toContain('Failed to fetch'));
  expect(await saved()).toMatchObject({ state: 'refused' });
  expect(post._jsonText).toContain(reviewManifest.id);
  post._submit();
  expect(post._status).toMatchObject({ state: 'refused' });
});
