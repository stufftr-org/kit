// @vitest-environment happy-dom

import { registerAction } from '@stufftr/plugins/actions';
import { registerManifestAt } from '@stufftr/render/byAddress';
import type { SignedEvent } from '@stufftr/signer';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it } from 'vitest';
import type { StrPostCard } from './render/postCard';
import './render/postElement';
import type { StrPostForm } from './render/postElement';
import { eventTarget } from './viewActions';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const pk = 'b'.repeat(64);

describe("StrPost's card: event actions", () => {
  it("shows plugins' controls for the post's manifest, with its address or id", async () => {
    customElements.define(
      'test-post-action',
      class extends HTMLElement {
        target?: string;
      }
    );
    registerAction({
      id: 'test-post-action',
      place: 'event-header',
      tagName: 'test-post-action',
      matches: (m) => m.id === reviewManifest.id,
    });
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const review: SignedEvent = {
      id: '1'.padStart(64, '0'),
      pubkey: pk,
      sig: 's',
      kind: 30078,
      created_at: 10,
      content: JSON.stringify({ rating: 5 }),
      tags: [
        ['d', 'review-1'],
        ['l', 'venue-review-page', 'stufftr'],
      ],
    };
    const el = document.createElement('str-post-form') as StrPostForm;
    Object.assign(el, { mode: 'view', events: [review] });
    document.body.append(el);
    const card = () => el.shadowRoot?.querySelector('str-post-card') as StrPostCard | null;
    for (let i = 0; i < 50 && !card(); i++) {
      await settle();
      await el.updateComplete;
    }
    await card()?.updateComplete;
    const action = card()?.shadowRoot?.querySelector('test-post-action') as {
      target?: string;
    } | null;
    expect(action?.target).toBe(`30078:${pk}:review-1`);
    el.remove();
    unregister();
  });

  it('targets addressable events by address', () => {
    expect(
      eventTarget({
        id: 'x',
        pubkey: 'pk',
        kind: 30023,
        created_at: 1,
        content: '',
        tags: [['d', 'a']],
      })
    ).toBe('30023:pk:a');
  });
});
