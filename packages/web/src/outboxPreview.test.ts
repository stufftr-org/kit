// @vitest-environment happy-dom
import type { OutboxItem } from '@stufftr/local';
import { MANIFEST_DRAFT } from '@stufftr/posts/browser';
import { nothing, render } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';
import { outboxPreview } from './outboxPreview';

afterEach(() => document.body.replaceChildren());

const item = (draft: OutboxItem['draft']): OutboxItem =>
  ({ id: 'd', pubkey: 'a'.repeat(64), state: 'draft', uploads: [], events: [], draft }) as never;

/** What a draft is, and the page it is shown on */
function shown(draft: OutboxItem['draft']) {
  const preview = outboxPreview(item(draft));
  const body = document.createElement('div');
  document.body.append(body);
  render(preview?.view() ?? nothing, body);
  return { about: preview?.about, body };
}

describe('drafts in the outbox (#1034)', () => {
  it('are a manifest as a page, with its id', () => {
    const manifest = { id: 'notes-v1', version: '1', metadata: { name: 'Notes' }, body: [] };
    const { about, body } = shown({ manifest: MANIFEST_DRAFT, formData: manifest });
    expect(about).toContain('notes-v1');
    expect(body.querySelector('str-dashboard')?.manifest).toEqual(manifest);
  });

  it('are a message as its whole text', () => {
    const { body } = shown({
      manifest: 'stufftr-chat',
      owner: 'stufftr-chat',
      formData: { conversation: 'nip17:x', text: '<b>Hello</b>' },
    });
    expect(body.textContent).toContain('<b>Hello</b>');
  });

  it('are a post, or say that it can’t be shown', async () => {
    const { about, body } = shown({ manifest: 'unknown-type', formData: { text: 'x' } });
    expect(about).toBe('Post');
    await expect.poll(() => body.textContent).toContain('can’t be shown');
  });
});
