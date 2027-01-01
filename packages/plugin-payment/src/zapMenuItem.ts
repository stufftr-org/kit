/**
 * "Zap" in posts' "⋯" menu and on a person's card (#124): `<str-zap>` for the post or person. Not for a private post, as a zap's
 * receipt is public; the element loads when it's opened
 */

import { registerAction } from '@stufftr/plugins/actions';
import { DEFAULT_ZAP_MESSAGES } from './web/zapMessages';

const zap = {
  label: DEFAULT_ZAP_MESSAGES.zap,
  tagName: 'str-zap',
  attributes: { panel: '' },
  load: () => import('./web/zap'),
};

registerAction({ ...zap, id: 'zap', place: 'event-menu', publicOnly: true });
registerAction({ ...zap, id: 'zap-person', place: 'person:card' });
