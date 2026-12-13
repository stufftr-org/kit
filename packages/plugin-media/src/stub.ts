/**
 * @stufftr/plugin-media/stub - Registers the `media` field as a stub, so its input and view (`/web`) load
 * when a manifest uses it (`loadField`, `loadFieldsFor`). Small: import it in apps and bundles
 * that should load the field on demand.
 */

import { registerField } from '@stufftr/plugins/fields';

registerField({ id: 'media', type: 'string', load: () => import('./web') });
