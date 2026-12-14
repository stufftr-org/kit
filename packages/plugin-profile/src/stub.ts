/**
 * @stufftr/plugin-profile/stub - Registers the `profile` field as a stub, so its input and view (`/web`) load
 * when a manifest uses it (`loadField`, `loadFieldsFor`). Small: import it in apps and bundles
 * that should load the field on demand.
 */

import { registerField } from '@stufftr/plugins/fields';
import { profileConsent } from './consent';

registerField({
  id: 'profile',
  type: 'profile[]',
  consent: profileConsent,
  load: () => import('./web'),
});
