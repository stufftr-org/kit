/**
 * User-facing text about a manifest being written (#560), with English defaults: what its check
 * found (`issue`, one sentence each), components changed since it was written (ADR-0024) and
 * publishing a post type placed inline as its own (#701). The spec field and `<str-spec-editor>`
 * use it; apps override any of it (e.g. translations).
 */

import type { ManifestIssue } from '@stufftr/manifest/loader';

export interface ManifestMessages {
  issues: (count: number) => string;
  noIssues: string;
  /** What one issue says, as a sentence; where it is (`path`) shows beside it, quieter */
  issue: (issue: ManifestIssue) => string;
  /** Offers to publish a post type placed inline as its own manifest (#701) */
  publishPart: (name: string) => string;
  /** It was published, and the page now names it */
  partPublished: (name: string) => string;
  signIn: string;
  failed: string;
  /** A component changed since the manifest was written (ADR-0024, Q32 on #698) */
  outdated: (type: string, recorded: string, current: string) => string;
  /** The button that applies its registered migration */
  migrate: (type: string, recorded: string, current: string) => string;
  /** The migration couldn't be applied; its problem follows */
  migrateFailed: (problem: string) => string;
  /** Above Publish (Q40.6 on #560): no post type of the user's has this id yet */
  publishesNew: string;
  /** Above Publish: the user's post type with this id (`name`) is replaced */
  replaces: (name: string) => string;
  /** Above Publish: exactly this manifest is already published (#701) */
  alreadyPublished: (name: string) => string;
  /** Above Publish: the user's own post type extending someone else's `name` is published (#701) */
  extendsTheirs: (name: string) => string;
  /** Above Publish: too few relays answered to tell whether it's new or replaces one (#705) */
  targetUnknown: string;
}

/** A sentence: capitalized, with a full stop */
const sentence = (text: string): string => {
  const capital = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?…]$/.test(capital) ? capital : `${capital}.`;
};

const written = (format = ''): string =>
  format === 'plain'
    ? 'several lines'
    : format === 'markdown'
      ? 'formatted text (Markdown)'
      : format;

const issueTexts: Readonly<Record<string, (issue: ManifestIssue) => string>> = {
  format: () =>
    'This isn’t a manifest: it needs "id", "version" and a "body" with a json-render spec',
  'body-format': () => 'There’s no body in a format this app can draw',
  'private-state': (i) =>
    `What is at ${i.detail} is the reader’s own: this only gets “true” when something is there`,
  'too-large': () => 'There’s too much: the rest is left out',
  'too-deep': (i) => `It nests too deep (more than ${i.limit ?? i.detail} levels)`,
  'parent-missing': (i) => `The manifest it extends (“${i.detail}”) wasn’t found`,
  'extends-cycle': () => 'It extends itself',
  'extends-too-deep': (i) => `It extends more than ${i.detail} levels of manifests`,
  'extends-too-many': (i) => `It extends more than ${i.detail} manifests in all`,
  'schema-ref': () => 'A $ref leads nowhere or in a circle',
  'relay-not-used': (i) => `This relay isn’t asked (only public wss:// relays are): ${i.detail}`,
  'schema-pattern': (i) => `This pattern can’t be used${i.detail ? `: ${i.detail}` : ''}`,
  'standard-content': ({ data: d }) =>
    `Kind ${d?.kind} posts take ${d?.content === 'plain' ? 'plain text' : d?.content} as their content (${d?.nip}), and this field writes ${written(d?.format)}`,
  'standard-tag': ({ data: d }) =>
    `The tag “${d?.tag}” isn’t standard in kind ${d?.kind} posts (${d?.nip})`,
  'standard-tag-value': ({ data: d }) =>
    `The tag “${d?.tag}” gets ${written(d?.format)}, where Nostr expects one line`,
  'standard-id': ({ data: d }) => `The identifier type “${d?.idType}” isn’t one ${d?.nip} lists`,
  'bare-ref': (i) =>
    `“${i.detail}” is a bare id: use the manifest’s address (30078:…) so other apps find it`,
  'duplicate-id': (i) => `The id “${i.detail}” is used twice`,
  'kind-restricted': (i) => `Kind ${i.detail} can only be written in advanced mode`,
  'd-restricted': () => 'This d tag can only be written in advanced mode',
  'contract-twice': (i) =>
    `The field “${i.detail}” has its contract both here and in the envelope’s "fields"`,
  'contract-inline': (i) =>
    `The field “${i.detail}” has its contract inline, but with more than one body it belongs in the envelope’s "fields"`,
  'field-unused': (i) => `The envelope’s field “${i.detail}” has no element with its id`,
  'removed-in-use': (i) => `“${i.detail}” is removed, but the manifest still uses it`,
  rule: (i) => `A rule uses “${i.detail}”, which isn’t a supported operator`,
  'persist-fallback': (i) =>
    i.detail === 'community'
      ? 'Kept in the group space the manifest runs in (the host names it); where it runs without one, in your private space or on this device'
      : `“${i.detail}” isn’t available here: kept in your private space or on this device`,
  'persist-nostr': () =>
    'A manifest’s values aren’t kept in the settings all your apps share: those are harmless preferences, written only by a component’s own button (“Use for all apps”)',
  'component-newer': (i) =>
    `It was written for a newer version of this component than this app has (${i.detail}): drawn as well as it can`,
  'component-migration': (i) =>
    `Its props couldn’t be moved to the current version (${i.detail}): drawn as written`,
};

const wrongValue = ({ code, keyword, limit, detail }: ManifestIssue): string => {
  if (detail) return detail;
  if (!keyword) return code;
  return limit === undefined || typeof limit === 'object'
    ? `This value doesn’t fit (${keyword}${Array.isArray(limit) ? `: ${limit.join(', ')}` : ''})`
    : `This value doesn’t fit (${keyword}: ${limit})`;
};

export const DEFAULT_MANIFEST_MESSAGES: ManifestMessages = {
  issues: (count) => (count === 1 ? '1 thing to check' : `${count} things to check`),
  noIssues: 'No problems found',
  issue: (issue) => sentence((issueTexts[issue.code] ?? wrongValue)(issue)),
  publishPart: (name) => `Publish “${name}” as its own post type`,
  partPublished: (name) =>
    `“${name}” is published; this manifest now names it. Publish this manifest too.`,
  signIn: 'Sign in to publish',
  failed: 'No relay took it',
  outdated: (type, recorded, current) =>
    `${type} has changed since this manifest was written (version ${recorded} → ${current}): check and test it before publishing.`,
  migrate: (type, recorded, current) => `Migrate ${type} (${recorded} → ${current})`,
  migrateFailed: (problem) => `The migration couldn’t be applied: ${problem}`,
  publishesNew: 'Publishes a new post type',
  replaces: (name) => `Replaces your post type “${name}”`,
  alreadyPublished: (name) =>
    `“${name}” is already published as it is: publishing again changes nothing`,
  extendsTheirs: (name) =>
    `Publishes your own post type that extends “${name}”: your changes are kept as changes, and its author’s updates still reach it`,
  targetUnknown: 'Couldn’t check whether you already have a post type with this id',
};
