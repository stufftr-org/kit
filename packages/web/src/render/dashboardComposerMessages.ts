/**
 * User-facing text of <str-dashboard-composer> (and the <str-dashboard> it previews), with English
 * defaults. Apps override any of it with its `messages` property (e.g. translations).
 */

import type { ManifestIssue } from '@stufftr/manifest/loader';
import { type DashboardMessages, DEFAULT_DASHBOARD_MESSAGES } from './dashboardMessages';

export interface DashboardComposerMessages extends DashboardMessages {
  json: string;
  /** The page edited element by element (#697) */
  elements: string;
  /** How the preview draws it: a new post's form, a post edited, a post or page shown */
  modes: Record<'compose' | 'edit' | 'view', string>;
  hint: string;
  preview: string;
  /** A phone's tabs (UI finding 6 on #691): the tree, the picked element's form */
  treeTab: string;
  elementTab: string;
  noPreview: string;
  issues: (count: number) => string;
  noIssues: string;
  /** Text that isn't JSON; the parser's message follows */
  notJson: (problem: string) => string;
  /** What one issue says, as a sentence; where it is (`path`) shows beside it, quieter */
  issue: (issue: ManifestIssue) => string;
  format: string;
  publish: string;
  publishing: string;
  published: string;
  /** Offers to publish a post type placed inline as its own manifest (#701) */
  publishPart: (name: string) => string;
  /** It was published, and the page now names it */
  partPublished: (name: string) => string;
  signIn: string;
  failed: string;
  /** A component changed since the manifest was written (ADR-0024, Q32 on #698) */
  outdated: (type: string, recorded: number, current: number) => string;
  /** The button that applies its registered migration to the text */
  migrate: (type: string, recorded: number, current: number) => string;
  /** The migration couldn't be applied; its problem follows */
  migrateFailed: (problem: string) => string;
  /** The confirmation before publishing while such components are unchanged */
  outdatedHeading: string;
  publishAnyway: string;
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
  body: () => 'There’s no body in a format this page can draw',
  'too-large': () => 'There’s too much: the rest is left out',
  'parent-missing': (i) => `The page it extends (“${i.detail}”) wasn’t found`,
  'extends-cycle': () => 'It extends itself',
  'schema-ref': () => 'A $ref leads nowhere or in a circle',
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
  'd-restricted': () => 'The d tag of kind 30078 can only be written in advanced mode',
  'contract-twice': (i) =>
    `The field “${i.detail}” has its contract both here and in the envelope’s "fields"`,
  'contract-inline': (i) =>
    `The field “${i.detail}” has its contract inline, but with more than one body it belongs in the envelope’s "fields"`,
  'field-unused': (i) => `The envelope’s field “${i.detail}” has no element with its id`,
  'removed-in-use': (i) => `“${i.detail}” is removed, but the page still uses it`,
  rule: (i) => `A rule uses “${i.detail}”, which isn’t a supported operator`,
  'persist-fallback': (i) =>
    i.detail === 'space:community'
      ? 'Kept in the group space the page runs in (the host names it); where it runs without one, in your private space or on this device'
      : `“${i.detail}” isn’t available here: kept in your private space or on this device`,
  'persist-nostr': () =>
    'A page’s values aren’t kept in the settings all your apps share: those are harmless preferences, written only by a component’s own button (“Use for all apps”)',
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

export const DEFAULT_DASHBOARD_COMPOSER_MESSAGES: DashboardComposerMessages = {
  ...DEFAULT_DASHBOARD_MESSAGES,
  json: 'JSON',
  elements: 'Elements',
  modes: { compose: 'New post', edit: 'Editing', view: 'Viewing' },
  hint: 'The page as JSON: a manifest whose body is a json-render spec. Text around the JSON (an AI’s answer) is ignored.',
  preview: 'Preview',
  treeTab: 'Tree',
  elementTab: 'Element',
  noPreview: 'Nothing to show yet',
  issues: (count) => (count === 1 ? '1 thing to check' : `${count} things to check`),
  noIssues: 'No problems found',
  notJson: (problem) => `Not valid JSON: ${problem}`,
  issue: (issue) => sentence((issueTexts[issue.code] ?? wrongValue)(issue)),
  format: 'Format',
  publish: 'Publish',
  publishing: 'Publishing…',
  published: 'Published',
  publishPart: (name) => `Publish “${name}” as its own post type`,
  partPublished: (name) => `“${name}” is published; the page now names it. Publish the page too.`,
  signIn: 'Sign in to publish',
  failed: 'No relay took it',
  outdated: (type, recorded, current) =>
    `${type} has changed since this manifest was written (version ${recorded} → ${current}): check and test it before publishing.`,
  migrate: (type, recorded, current) => `Migrate ${type} (${recorded} → ${current})`,
  migrateFailed: (problem) => `The migration couldn’t be applied: ${problem}`,
  outdatedHeading: 'Publish with the current versions?',
  publishAnyway: 'Publish',
};
