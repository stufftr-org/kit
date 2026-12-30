/**
 * "Zap" in posts' "⋯" menu (#124): `<str-zap>` for the post. Not for a private post, as a zap's
 * receipt is public; the element loads when it's opened
 */

import { registerAction } from '@stufftr/plugins/actions';
import { DEFAULT_ZAP_MESSAGES } from './web/zapMessages';

registerAction({
  place: 'event-menu',
  id: 'zap',
  label: DEFAULT_ZAP_MESSAGES.zap,
  tagName: 'str-zap',
  attributes: { panel: '' },
  publicOnly: true,
  load: () => import('./web/zap'),
});
