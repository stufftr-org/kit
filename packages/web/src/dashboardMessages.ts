/**
 * User-facing text of <str-dashboard> and <str-dashboard-composer>, with English defaults. Apps
 * override any of it with their `messages` property (e.g. translations).
 */

import type { ManifestIssue } from '@stufftr/manifest/loader';

export interface DashboardMessages {
  loading: string;
  /** The address has no dashboard, or it can't be read */
  notFound: string;
  /** A component no package on this page registered */
  unknownComponent: (id: string) => string;
  componentFailed: (id: string) => string;
}

export const DEFAULT_DASHBOARD_MESSAGES: DashboardMessages = {
  loading: 'Loading…',
  notFound: 'This page could not be loaded',
  unknownComponent: (id) => `“${id}” isn’t available here`,
  componentFailed: (id) => `“${id}” could not be loaded`,
};

export interface DashboardComposerMessages extends DashboardMessages {
  heading: string;
  json: string;
  hint: string;
  preview: string;
  noPreview: string;
  issues: (count: number) => string;
  noIssues: string;
  /** Text that isn't JSON; the parser's message follows */
  notJson: (problem: string) => string;
  /** What one issue says; `path` is a JSON pointer into the dashboard */
  issue: (issue: ManifestIssue) => string;
  format: string;
  publish: string;
  publishing: string;
  published: string;
  signIn: string;
  failed: string;
}

const issueTexts: Readonly<Record<string, (issue: ManifestIssue) => string>> = {
  format: () => 'missing or not what a dashboard needs ("format": 2, "id", "version", "root")',
  'too-large': () => 'too much: the rest is left out',
  'duplicate-id': (i) => `the id “${i.detail}” is used twice`,
  'unknown-component': (i) => `no component “${i.detail}” on this page`,
  'unknown-input': (i) => `the component has no input “${i.detail}”`,
  'unknown-output': (i) => `the component has no output “${i.detail}”`,
  'unknown-state': (i) => `“${i.detail}” isn’t in "state"`,
  bind: () => 'a binding is { "$bind": "<state key>" } and nothing else',
  rule: (i) => `unknown operator “${i.detail}”`,
  'rule-variable': (i) => `“${i.detail}”: rules read state.…, screen.… and user.…`,
  'state-default': () => 'the default doesn’t fit its own schema',
  'schema-ref': () => 'a $ref that leads nowhere or in a circle',
  'schema-pattern': () => 'a pattern that can’t be used',
};

const wrongValue = ({ keyword, limit }: ManifestIssue): string =>
  limit === undefined || typeof limit === 'object'
    ? `doesn’t fit (${keyword}${Array.isArray(limit) ? `: ${limit.join(', ')}` : ''})`
    : `doesn’t fit (${keyword}: ${limit})`;

export const DEFAULT_DASHBOARD_COMPOSER_MESSAGES: DashboardComposerMessages = {
  ...DEFAULT_DASHBOARD_MESSAGES,
  heading: 'Dashboard',
  json: 'JSON',
  hint: 'The page’s components as JSON. Text around the JSON (an AI’s answer) is ignored.',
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
};
