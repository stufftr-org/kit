// @vitest-environment happy-dom
import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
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

it('shows a manifest’s own post as what it is', async () => {
  const post = document.createElement('str-post') as StrPost;
  Object.assign(post, { mode: 'view', event });
  document.body.append(post);
  const card = () => post.shadowRoot?.querySelector('str-manifest-card');
  await vi.waitFor(() => expect(card()?.shadowRoot?.querySelector('strong')).toBeTruthy(), {
    timeout: 5000,
  });
  expect(card()?.shadowRoot?.textContent).toContain(name);
  expect(card()?.address).toBe(`30078:${pubkey}:stufftr:${reviewManifest.id}`);
});

it('says its name in a preview', async () => {
  const preview = document.createElement('str-post-preview') as StrPostPreview;
  Object.assign(preview, { event });
  document.body.append(preview);
  await vi.waitFor(() =>
    expect(preview.shadowRoot?.querySelector('.title')?.textContent).toBe(name)
  );
});
