// @vitest-environment happy-dom

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import type { NostrPostManifest } from '@stufftr/manifest/types';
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
  content: 'Performers: somebody else',
  tags: [
    ['update', 'bands', 'remove', 'content', 'Performers: Slayer'],
    ['update', 'bands', 'add', 'a', page],
    ['update', 'bands', 'add', 'content', `Performers: nostr:${encodeNaddr(page)}`],
  ],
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

describe('suggested changes made with tags (#965)', () => {
  it('lists what the tags change, not what the comment says', () => {
    expect(listed(event)).toBe('Performers: kreator musician');
    expect(listed(event, new Map([[page, 'Kreator']]))).toBe('Performers: Kreator');
  });

  it('leaves out one the post has overtaken', () => {
    expect(listed({ ...event, content: 'Two bands.\nPerformers: Faust' })).toBe('');
  });
});
