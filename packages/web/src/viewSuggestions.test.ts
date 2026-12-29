// @vitest-environment happy-dom

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { withUpdates } from '@stufftr/posts';
import { render } from 'lit';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SUGGESTION_MESSAGES, renderSuggestions } from './viewSuggestions';

const page = `30818:${'a'.repeat(64)}:kreator-musician`;
const manifest = {
  id: 'gig',
  version: '1',
  fields: [
    {
      id: 'bands',
      type: 'ref[]',
      uiPlugin: 'entity',
      metadata: { label: 'Performers' },
      mapTo: [
        { kind: 31923, target: 'tag', tagName: 'a' },
        { kind: 31923, target: 'content' },
      ],
    },
  ],
} as unknown as NostrPostManifest;
const event: DisplayableEvent = {
  id: 'e1',
  kind: 31923,
  pubkey: 'author',
  created_at: 1,
  content: 'Two bands.\nPerformers: Slayer',
  tags: [['d', 'x']],
};
const suggestion: DisplayableEvent = {
  ...event,
  id: 'c1',
  kind: 1111,
  pubkey: 'fan',
  content: `update:bands:nostr:${encodeNaddr(page)}`,
  tags: [],
};

const listed = (post: DisplayableEvent, names?: Map<string, string>): string => {
  const host = document.createElement('div');
  const options = {
    accepted: new Set<string>(),
    onToggle: () => undefined,
    messages: DEFAULT_SUGGESTION_MESSAGES,
    context: { event: post, manifest, names },
  };
  render(renderSuggestions([suggestion], options), host);
  return (host.querySelector('.view-suggestion-line')?.textContent ?? '').trim();
};

const applied = () => withUpdates(event, manifest, [suggestion], ['fan']);

describe('suggested pages (#965)', () => {
  it('lists the pages by name', () => {
    expect(listed(event)).toBe('Performers: kreator musician');
    expect(listed(event, new Map([[page, 'Kreator']]))).toBe('Performers: Kreator');
  });

  it('leaves out one the post has already', () => {
    expect(listed(applied())).toBe('');
  });
});
