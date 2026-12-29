// @vitest-environment happy-dom
import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import { registerManifestOpener } from '@stufftr/posts/browser';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { afterEach, expect, it, vi } from 'vitest';
import './builtInFields';
import './postPreview';
import type { StrPostPreview } from './postPreview';
import './render/postElement';
import type { StrPost } from './render/postElement';
import './render/renderLoaders';

afterEach(() => document.body.replaceChildren());
const pubkey = 'b'.repeat(64);
const event = {
  ...envelopeToEvent(reviewManifest as never, pubkey),
  id: 'c'.repeat(64),
  sig: '',
};
const name = (reviewManifest as { metadata?: { name?: string } }).metadata?.name ?? '';

it('shows a manifest’s own post by its name, with Open where the app answers', async () => {
  const opened = vi.fn();
  const stop = registerManifestOpener(opened);
  const post = document.createElement('str-post') as StrPost;
  Object.assign(post, { mode: 'view', event });
  document.body.append(post);
  const card = () => post.shadowRoot?.querySelector('str-post-card')?.shadowRoot;
  const open = () =>
    card()?.querySelector('str-open-manifest')?.shadowRoot?.querySelector('button');
  await vi.waitFor(() => expect(open()).toBeTruthy(), { timeout: 5000 });
  open()?.click();
  expect(opened).toHaveBeenCalledWith({
    address: `30078:${pubkey}:stufftr:${reviewManifest.id}`,
  });
  expect(post._page?.view.values).toMatchObject({ name });
  stop();
});

it('says its name in a preview', async () => {
  const preview = document.createElement('str-post-preview') as StrPostPreview;
  Object.assign(preview, { event });
  document.body.append(preview);
  await vi.waitFor(() =>
    expect(preview.shadowRoot?.querySelector('.title')?.textContent).toBe(name)
  );
});
