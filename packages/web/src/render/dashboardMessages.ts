/**
 * User-facing text of <str-dashboard>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations). <str-dashboard-composer>'s are in
 * ./dashboardComposerMessages.
 */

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
