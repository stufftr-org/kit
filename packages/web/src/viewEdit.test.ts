// @vitest-environment happy-dom

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/standardPost';
import { render } from 'lit';
import { describe, expect, it } from 'vitest';
import { setComposerDefaults } from './composerDefaults';
import type { StrPostForm } from './render/postElement';
import { DEFAULT_EDIT_MESSAGES, renderInlineComposer } from './viewEdit';

const note: DisplayableEvent = {
  id: 'a'.repeat(64),
  pubkey: 'b'.repeat(64),
  sig: 's',
  kind: 1,
  created_at: 1,
  content: 'hello',
  tags: [],
};

const editorOf = (editPubkey: string, event: DisplayableEvent = note) => {
  const host = document.createElement('div');
  render(
    renderInlineComposer(event, {
      showInlineComposer: true,
      editPubkey,
      effectiveManifest: STANDARD_KIND1_POST_MANIFEST,
      onComposerClose: () => undefined,
      onError: () => undefined,
      messages: DEFAULT_EDIT_MESSAGES,
    }),
    host
  );
  return host.querySelector('str-post-form') as StrPostForm;
};

describe('a card’s inline editor (#698)', () => {
  it('edits an addressable event as its author with StrPost, replacing it', () => {
    const article: DisplayableEvent = {
      ...note,
      kind: 30023,
      tags: [['d', 'x']],
    } as DisplayableEvent;
    const form = editorOf(note.pubkey, article);
    expect(form.mode).toBe('edit');
    expect(form.event).toBe(article);
    expect(form.publisher).toBeUndefined();
  });

  it('publishes a kind 1 note’s or someone else’s edit as an update comment', () => {
    const own = editorOf(note.pubkey);
    expect(own.mode).toBe('edit');
    expect(typeof own.publisher).toBe('function');
    const other = editorOf('c'.repeat(64));
    expect(other.messages).toEqual({
      saveChanges: DEFAULT_EDIT_MESSAGES.suggestSubmit,
      publishing: DEFAULT_EDIT_MESSAGES.suggestSubmitting,
    });
    expect(typeof other.publisher).toBe('function');
  });

  it('publishes an update comment now only: no draft, time or later upload (#705 review)', () => {
    setComposerDefaults({ schedule: true, drafts: true, uploadLater: true });
    try {
      const other = editorOf('c'.repeat(64));
      expect([other.schedule, other.drafts, other.uploadLater]).toEqual([false, false, false]);
    } finally {
      setComposerDefaults({ schedule: false, drafts: false, uploadLater: false });
    }
  });
});
