/** "On this device" in "⋯" menus; <str-post-local> itself loads when it's opened */

import { waitingCount } from '@stufftr/local/browser';
import { DEFAULT_LOCAL_MESSAGES } from '@stufftr/local/web';
import { registerAction } from '@stufftr/plugins/actions';

registerAction({
  place: 'event-menu',
  id: 'local',
  label: DEFAULT_LOCAL_MESSAGES.heading,
  tagName: 'str-post-local',
  load: () => import('@stufftr/local/web/local'),
  attributes: { 'no-edit': '' },
  count: waitingCount,
});
