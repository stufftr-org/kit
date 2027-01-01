// @vitest-environment happy-dom

import type { Envelope } from '@stufftr/manifest/envelope';
import { checkManifest } from '@stufftr/render/checkManifest';
import { manifestForm, manifestFormEnvelope, manifestFormJson } from '@stufftr/render/manifestForm';
import '@stufftr/web/render';
import '@stufftr/web/built-in-fields';
import type { StrPost } from '@stufftr/web/post';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import '../web';

afterEach(() => document.body.replaceChildren());
// What the post still loads after the test, loaded before the environment goes: Publish's split
// button, the spec field's check (its Zod part) (#705), and its outbox part with all its files
afterAll(async () => {
  await Promise.all([import('@stufftr/ui/web/split-button'), checkManifest(page)]);
  await vi.dynamicImportSettled();
});

const page = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'gigs',
  version: '1.0.0',
  body: [
    {
      format: 'json-render@0.24',
      spec: { root: 'x', elements: { x: { type: 'StrFeed', props: {}, children: [] } } },
    },
  ],
} as unknown as Envelope;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('a manifest written as a post of the manifest form (#560 step 7)', () => {
  it('draws its keys and its body, and shows the manifest itself as JSON', async () => {
    const form = manifestForm(page);
    const post = document.createElement('str-post') as StrPost;
    post.manifest = manifestFormEnvelope(form);
    post.values = form.values;
    post.jsonCodec = manifestFormJson(form);
    document.body.append(post);
    const inner = () =>
      post.shadowRoot?.querySelector('str-render')?.shadowRoot?.querySelector('str-post') as
        | StrPost
        | null
        | undefined;
    for (let i = 0; i < 80 && !inner()?.shadowRoot?.querySelector('button.str-filled'); i++) {
      await settle();
      await post.updateComplete;
    }
    const drawn = inner();
    expect(drawn).toBeTruthy();
    if (!drawn) return;
    // The ⋯ menu's JSON (`toggleJson`)
    (drawn as unknown as { _asJson: boolean })._asJson = true;
    drawn.requestUpdate();
    await drawn.updateComplete;
    const area = drawn.shadowRoot?.querySelector('.post-json textarea') as HTMLTextAreaElement;
    expect(JSON.parse(area.value)).toEqual(page);
  });
});
