import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Every element has a React component (#824), in `@stufftr/react` or in its package's `/react`
 * entry, or is named here with the reason it needs none.
 */
const NONE: Record<string, readonly string[]> = {
  'parts of a chat, which draws them': [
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
    'str-chat-input',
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
    'str-community-preview',
  ],
  'parts of a chat’s details for Concord communities, which draw them': [
    'str-concord-access',
    'str-concord-bans',
    'str-concord-channel',
    'str-concord-invites',
    'str-concord-manage',
    'str-concord-person',
  ],
  'parts of a post or its form, which draw them': [
    'str-completing-textarea',
    'str-field-action-panel',
    'str-field-frame',
    'str-note-text',
    'str-open-manifest',
    'str-post-card',
    'str-post-draft',
    'str-post-pin',
    // Under a text field: the photos linked in it
    'str-media-in-text',
    'str-post-preview',
    'str-post-previews',
    'str-relays-ask',
    'str-unencrypted-files',
    'str-waiting-note',
  ],
  'parts of a text field or a post’s reactions, which draw them': [
    'str-emoji-button',
    'str-emoji-picker',
  ],
  'parts of a field’s input, an agenda or a calendar import, which draw them': [
    'str-calendar-days',
    'str-import-entry',
    'str-import-list',
    'str-markdown-toolbar',
    'str-venue-entity-create',
    'str-venue-page-draft',
    'str-venue-list',
    'str-venue-wiki-publish',
    'str-wiki-entity-publish',
  ],
  'made as real React components in @stufftr/map/react': [
    'str-map',
    'str-map-place',
    'str-map-search',
    'str-map-settings',
  ],
  'a part of `StrPersonScan`, which draws it': ['str-qr-scan'],
  'a part of `StrSpecEditor`, which draws it': ['str-spec-page'],
};

const PACKAGES = new URL('../../', import.meta.url);
const code = readdirSync(PACKAGES)
  .flatMap((name) => {
    const src = new URL(`${name}/src/`, PACKAGES);
    return (readdirSync(src, { recursive: true }) as string[])
      .filter((file) => /(?<!\.test)\.tsx?$/.test(file))
      .map((file) => readFileSync(new URL(file, src), 'utf8'));
  })
  .join('\n');
const found = (pattern: RegExp): Set<string> =>
  new Set([...code.matchAll(pattern)].map((match) => match[1] ?? ''));

const elements = found(/@customElement\(\s*'(str-[a-z-]+)'/g);
/** By `strComponent` and `fieldInput`, or written by hand as `@stufftr/react`'s feed and outbox */
const components = new Set([
  ...found(/(?:strComponent|fieldInput)<[^>]*>\(\s*'(str-[a-z-]+)'/g),
  ...found(/interface IntrinsicElements \{\s*'(str-[a-z-]+)'/g),
]);
const none = new Set(Object.values(NONE).flat());

describe('every element', () => {
  it('has a React component, or a reason to have none', () => {
    expect([...elements].filter((tag) => !components.has(tag) && !none.has(tag))).toEqual([]);
  });

  it('is not named here once it has one, or is gone', () => {
    expect([...none].filter((tag) => components.has(tag) || !elements.has(tag))).toEqual([]);
  });
});
