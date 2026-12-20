/**
 * User-facing text of <str-dashboard> and <str-dashboard-composer>, with English defaults. Apps
 * override any of it with their `messages` property (e.g. translations).
 */

import type { ManifestIssue } from '@stufftr/manifest/loader';

export interface DashboardMessages {
  loading: string;
  /** The address has no page, or it can't be read */
  notFound: string;
  /** The page can't be drawn: its first problems follow */
  cantShow: string;
}

export const DEFAULT_DASHBOARD_MESSAGES: DashboardMessages = {
  loading: 'Loading…',
  notFound: 'This page could not be loaded',
  cantShow: 'This page can’t be shown:',
};

export interface DashboardComposerMessages extends DashboardMessages {
  json: string;
  /** The page edited element by element (#697) */
  elements: string;
  /** How the preview draws it: a new post's form, a post edited, a post or page shown */
  modes: Record<'compose' | 'edit' | 'view', string>;
  hint: string;
  preview: string;
  noPreview: string;
  issues: (count: number) => string;
  noIssues: string;
  /** Text that isn't JSON; the parser's message follows */
  notJson: (problem: string) => string;
  /** What one issue says; `path` is a JSON pointer into the manifest */
  issue: (issue: ManifestIssue) => string;
  format: string;
  publish: string;
  publishing: string;
  published: string;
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

const issueTexts: Readonly<Record<string, (issue: ManifestIssue) => string>> = {
  format: () => 'not a manifest ("id", "version", and a "body" with a json-render spec)',
  body: () => 'no body in a format this page can draw',
  'too-large': () => 'too much: the rest is left out',
  'parent-missing': (i) => `the page it extends (“${i.detail}”) wasn’t found`,
  'extends-cycle': () => 'it extends itself',
  'schema-ref': () => 'a $ref that leads nowhere or in a circle',
  'schema-pattern': () => 'a pattern that can’t be used',
  'standard-content': (i) => `not standard Nostr: ${i.detail}`,
  'standard-tag': (i) => `not standard Nostr: ${i.detail}`,
  'standard-tag-value': (i) => `not standard Nostr: ${i.detail}`,
  'standard-id': (i) => `not standard Nostr: ${i.detail}`,
  'persist-fallback': (i) =>
    `${
      i.detail === 'space:community'
        ? 'community spaces aren’t supported yet'
        : `“${i.detail}” isn’t available here`
    }: kept in your private space / on this device`,
  'persist-nostr': () =>
    'a page’s values aren’t kept in the settings all your apps share: those are harmless preferences, written only by a component’s own button (“Use for all apps”)',
  'component-newer': (i) =>
    `written for a newer version of this component than this app has (${i.detail}): drawn as well as it can`,
  'component-migration': (i) =>
    `its props couldn’t be moved to the current version (${i.detail}): drawn as written`,
};

const wrongValue = ({ code, keyword, limit, detail }: ManifestIssue): string => {
  if (detail) return detail;
  if (!keyword) return code;
  return limit === undefined || typeof limit === 'object'
    ? `doesn’t fit (${keyword}${Array.isArray(limit) ? `: ${limit.join(', ')}` : ''})`
    : `doesn’t fit (${keyword}: ${limit})`;
};

export const DEFAULT_DASHBOARD_COMPOSER_MESSAGES: DashboardComposerMessages = {
  ...DEFAULT_DASHBOARD_MESSAGES,
  json: 'JSON',
  elements: 'Elements',
  modes: { compose: 'New post', edit: 'Editing', view: 'Viewing' },
  hint: 'The page as JSON: a manifest whose body is a json-render spec. Text around the JSON (an AI’s answer) is ignored.',
  preview: 'Preview',
  noPreview: 'Nothing to show yet',
  issues: (count) => (count === 1 ? '1 thing to check' : `${count} things to check`),
  noIssues: 'No problems found',
  notJson: (problem) => `Not valid JSON: ${problem}`,
  issue: (issue) => `${issue.path || '/'}: ${(issueTexts[issue.code] ?? wrongValue)(issue)}`,
  format: 'Format',
  publish: 'Publish',
  publishing: 'Publishing…',
  published: 'Published',
  signIn: 'Sign in to publish',
  failed: 'No relay took it',
  outdated: (type, recorded, current) =>
    `${type} has changed since this manifest was written (version ${recorded} → ${current}): check and test it before publishing.`,
  migrate: (type, recorded, current) => `Migrate ${type} (${recorded} → ${current})`,
  migrateFailed: (problem) => `The migration couldn’t be applied: ${problem}`,
  outdatedHeading: 'Publish with the current versions?',
  publishAnyway: 'Publish',
};
