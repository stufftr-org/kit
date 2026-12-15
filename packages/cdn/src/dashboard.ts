/**
 * @stufftr/cdn - dashboard: pages as data (<str-dashboard>, <str-dashboard-composer>). The
 * components of web and the domains are stubs here: in the split build each loads when placed.
 */

import '@stufftr/article/components';
import '@stufftr/calendar/components';
import '@stufftr/list/components';
import '@stufftr/wiki/components';
import '@stufftr/web/dashboard';
import '@stufftr/web/dashboard-composer';

// Checking, publishing and finding dashboards (kind 30078, labelled `dashboard`)
export {
  type ComponentContract,
  type Dashboard,
  type DashboardNode,
  type DashboardOptions,
  isDashboard,
  type LoadedDashboard,
  loadDashboard,
  loadDashboardJson,
} from '@stufftr/manifest/dashboard';
export {
  DASHBOARD_TYPE_FILTER,
  dashboardToEvent,
  eventToDashboard,
  fetchDashboard,
} from '@stufftr/manifest/dashboardEvents';
// What a dashboard can place: the page's own elements too
export { type Component, listComponents } from '@stufftr/plugins/components';
export {
  type DashboardComposerMessages,
  type DashboardMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
  DEFAULT_DASHBOARD_MESSAGES,
} from '@stufftr/web/dashboard-composer';
