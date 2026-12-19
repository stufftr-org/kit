// @vitest-environment happy-dom

import { registerManifest } from '@stufftr/manifest/registered';
import { describe, expect, it, vi } from 'vitest';
import './wikiView';
import { registerAction } from '@stufftr/plugins/actions';

/** A relay that answers every REQ with EOSE */
class EmptyRelay {
  onopen?: () => void;
  onmessage?: (message: { data: string }) => void;
  onerror?: () => void;
  constructor() {
    setTimeout(() => this.onopen?.(), 0);
  }
  send(data: string) {
    const [type, subId] = JSON.parse(data) as [string, string];
    if (type !== 'REQ') return;
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(['EOSE', subId]) }), 0);
  }
  close() {}
}

describe('<str-wiki-view> without a manifest', () => {
  it('draws a page with the post type its label names (registered by the app)', async () => {
    vi.stubGlobal('WebSocket', EmptyRelay);
    registerManifest({
      id: 'cafe-entity-test',
      version: '1.0.0',
      fields: [
        {
          id: 'beans',
          type: 'string',
          uiPlugin: 'text',
          mapTo: [{ kind: 30818, target: 'table' }],
          metadata: { label: 'Coffee beans' },
        },
      ],
    });
    const view = document.createElement('str-wiki-view') as HTMLElement & {
      event: unknown;
      updateComplete: Promise<boolean>;
    };
    view.event = {
      id: 'e1',
      pubkey: 'a'.repeat(64),
      sig: 's',
      kind: 30818,
      created_at: 1,
      content: '| Field | Value |\n|-------|-------|\n| beans | Ethiopia |',
      tags: [
        ['d', 'louvre-cafe'],
        ['L', 'nostr-post'],
        ['l', 'cafe-entity-test', 'nostr-post'],
      ],
    };
    document.body.appendChild(view);
    // The post type is drawn by <str-post-form> (`@stufftr/web/render`, loaded by the app, #698):
    // the wiki gives it the type's id and the page's values read with it
    await vi.waitFor(
      () => {
        const post = view.shadowRoot?.querySelector('str-post-form') as unknown as {
          postType?: string;
          values?: Record<string, unknown>;
          shown?: { id: string };
        } | null;
        expect(post?.postType).toBe('cafe-entity-test');
        expect(post?.values).toMatchObject({ beans: 'Ethiopia' });
        expect(post?.shown?.id).toBe('e1');
      },
      { timeout: 5000 }
    );
    vi.unstubAllGlobals();
  });
});

describe('<str-wiki-view> entity actions', () => {
  it("shows plugins' controls for the entity type, with the shown version's address", async () => {
    vi.stubGlobal('WebSocket', EmptyRelay);
    customElements.define(
      'test-save-action',
      class extends HTMLElement {
        target?: string;
      }
    );
    registerAction({
      id: 'test-save-action',
      place: 'event-header',
      tagName: 'test-save-action',
      matches: (manifest) => manifest.id === 'listed-entity-test',
    });
    const view = document.createElement('str-wiki-view') as HTMLElement & {
      event: unknown;
      manifest: unknown;
      updateComplete: Promise<boolean>;
    };
    view.manifest = { id: 'listed-entity-test', version: '1.0.0', fields: [] };
    view.event = {
      id: 'e2',
      pubkey: 'b'.repeat(64),
      sig: 's',
      kind: 30818,
      created_at: 1,
      content: '',
      tags: [['d', 'tap-house-venue']],
    };
    document.body.appendChild(view);
    await vi.waitFor(() => {
      const action = view.shadowRoot?.querySelector('test-save-action') as { target?: string };
      expect(action?.target).toBe(`30818:${'b'.repeat(64)}:tap-house-venue`);
    });

    view.manifest = { id: 'other-entity-test', version: '1.0.0', fields: [] };
    await view.updateComplete;
    expect(view.shadowRoot?.querySelector('test-save-action')).toBeNull();
    vi.unstubAllGlobals();
  });
});
