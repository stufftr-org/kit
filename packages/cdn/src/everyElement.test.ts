import { readdirSync, readFileSync } from 'node:fs';
import '@stufftr/ai/components';
import '@stufftr/article/components';
import '@stufftr/calendar/components';
import '@stufftr/chat/components';
import '@stufftr/list/components';
import '@stufftr/map/components';
import '@stufftr/plugin-payment/components';
import '@stufftr/plugin-profile/components';
import '@stufftr/plugin-venue/components';
import '@stufftr/web/components';
import '@stufftr/wiki/components';
import { listComponents } from '@stufftr/plugins/components';
import { describe, expect, it } from 'vitest';

/**
 * "A component works in a manifest" (AGENTS.md): every element of the packages is registered as a
 * component, or is a part of one and named here.
 */

/** Parts: other elements draw them, nobody places them */
const PARTS = [
  // In a post's form
  'str-unencrypted-files',
  // In `StrAppNav` and `StrChatPanel`
  'str-chat-list',
  // In `StrPostLocal`
  'str-kept-settings',
  'str-post-backup',
  'str-post-outbox',
  'str-post-relay-health',
  'str-post-storage',
  'str-post-sync',
  // `StrPost` with an `address` shows the same
  'str-post-address',
  // In a feed: the reader's own drafts
  'str-post-draft',
  // Under a text field: the photos linked in it
  'str-media-in-text',
  // In `StrFeed` with an `itemHeight`
  'str-post-preview',
  'str-post-previews',
  // Adds itself to the page
  'str-activity',
  // In a chat, for an invite link
  'str-community-preview',
  // On a private post
  'str-post-private',
  'str-ai-fill',
  'str-calendar-days',
  'str-import-entry',
  'str-import-list',
  'str-calendar-save',
  // In an event's ⋯ menu
  'str-calendar-suggest',
  'str-chat-ask',
  'str-chat-ask-form',
  'str-chat-community',
  'str-chat-details',
  'str-chat-disappearing',
  'str-chat-group-manifest',
  'str-chat-storage',
  'str-chat-file',
  'str-chat-form',
  'str-chat-forward',
  'str-chat-history',
  'str-chat-info',
  'str-chat-invitation',
  'str-chat-join-request',
  'str-chat-lazy',
  'str-chat-leave',
  'str-chat-list-details',
  'str-chat-manifest',
  'str-chat-media',
  'str-chat-new',
  'str-chat-notices',
  'str-chat-offers',
  'str-chat-people',
  'str-chat-person',
  'str-chat-posts',
  'str-chat-search',
  'str-chat-sync',
  'str-chat-waiting',
  'str-completing-textarea',
  // In text fields and after a post's reactions
  'str-emoji-button',
  'str-emoji-picker',
  'str-compose-linked',
  // In a Concord community's details
  'str-concord-access',
  'str-concord-bans',
  'str-concord-channel',
  'str-concord-invites',
  'str-concord-manage',
  'str-concord-person',
  'str-dry-run-publish',
  'str-embed',
  'str-entity',
  'str-field-action-panel',
  'str-field-frame',
  'str-ics-download',
  'str-kept-place',
  'str-lightning',
  'str-link',
  'str-list-filters',
  'str-list-save',
  'str-map-place',
  'str-map-search',
  'str-markdown-live',
  'str-markdown-toolbar',
  'str-markdown-wysiwyg',
  'str-media-gallery',
  'str-note-text',
  'str-payment-qr',
  'str-open-manifest',
  'str-post-card',
  'str-post-destination',
  'str-post-embed',
  'str-post-fields',
  'str-post-menu',
  // In a post's "⋯" menu, from the app's menu
  'str-post-pin',
  'str-qr',
  // In `StrPersonScan`
  'str-qr-scan',
  'str-relays-ask',
  'str-render',
  'str-rsvp',
  'str-spec-editor',
  'str-spec-page',
  'str-unencrypted-files',
  'str-venue-entity-create',
  'str-venue-page-draft',
  'str-venue-list',
  'str-venue-wiki-publish',
  'str-waiting-note',
  'str-wiki-article',
  'str-wiki-enhance',
  'str-wiki-entity-publish',
  // Of `@stufftr/ui`: what other elements are built from
  'str-choice-list',
  'str-confirm-dialog',
  'str-copy',
  'str-dialog',
  'str-drop-zone',
  'str-event-data',
  'str-keep-prompt',
  'str-kept-data',
  'str-lightbox',
  'str-menu-button',
  'str-popover-panel',
  'str-prompt-dialog',
  'str-removable-chip',
  'str-reorder',
  'str-search-box',
  'str-search-list',
  'str-snackbar',
  'str-split-button',
  'str-tick-list',
  'str-tree',
  // Signing in is code by design
  'str-account-switcher',
];

const PACKAGES = new URL('../../', import.meta.url);

/** The files with elements: `pwa`'s are code by design */
const sources = readdirSync(PACKAGES)
  .filter((name) => name !== 'pwa')
  .flatMap((name) => {
    const src = new URL(`${name}/src/`, PACKAGES);
    return (readdirSync(src, { recursive: true }) as string[])
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .map((file) => readFileSync(new URL(file, src), 'utf8'));
  });
const found = (pattern: RegExp): Set<string> =>
  new Set(sources.flatMap((code) => [...code.matchAll(pattern)].map((match) => match[1] ?? '')));

const elements = found(/(?:@customElement|customElements\.define)\(\s*'(str-[a-z-]+)'/g);
const components = new Set(listComponents().map(({ tagName }) => tagName));
/** A field plugin's input and view: placed as its field (`StrStars`, …) */
const isField = (tag: string): boolean => /-(input|view)$/.test(tag);

describe('every element', () => {
  it('works in a manifest, or is a part of one that does', () => {
    const named = new Set(PARTS);
    const missing = [...elements].filter(
      (tag) => !components.has(tag) && !isField(tag) && !named.has(tag)
    );
    expect(missing).toEqual([]);
  });

  it('is not named here once it is a component, or gone', () => {
    expect(PARTS.filter((tag) => components.has(tag) || !elements.has(tag))).toEqual([]);
  });
});
