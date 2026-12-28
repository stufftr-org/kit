/**
 * User-facing text of <str-dashboard>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations).
 */

import { DEFAULT_LINK_RELAYS_MESSAGES, type LinkRelaysMessages } from './linkRelaysMessages';

export interface DashboardMessages extends LinkRelaysMessages {
  loading: string;
  /** The address has no page, or it can't be read */
  notFound: string;
  /** Above a page that is the user's draft */
  draft: string;
  /** The page can't be drawn: its first problems follow */
  cantShow: string;
  /** The "⋯" of an open manifest */
  copyJson: string;
  copied: string;
  copyFailed: string;
  edit: string;
}

export const DEFAULT_DASHBOARD_MESSAGES: DashboardMessages = {
  ...DEFAULT_LINK_RELAYS_MESSAGES,
  loading: 'Loading…',
  notFound: 'This page could not be loaded',
  draft:
    'A draft: only you have it. Publish it before others can use it, or read what is posted with it.',
  cantShow: 'This page can’t be shown:',
  copyJson: 'Copy JSON',
  copied: 'Copied',
  copyFailed: 'Could not copy',
  edit: 'Edit',
};
