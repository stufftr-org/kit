/**
 * @stufftr/plugin-venue/stub - Registers the `venue` field as a stub, so its input and view (`/web`) load
 * when a manifest uses it (`loadField`, `loadFieldsFor`). Small: import it in apps and bundles
 * that should load the field on demand.
 */

import { registerField } from '@stufftr/plugins/fields';
import { VENUE_ID_SCHEMES } from './idSchemes';

registerField({
  id: 'venue',
  type: 'geo[]',
  ids: { schemes: VENUE_ID_SCHEMES },
  load: () => import('./web'),
});
