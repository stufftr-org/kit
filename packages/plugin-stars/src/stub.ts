/**
 * @stufftr/plugin-stars/stub - Registers the `stars` and `chapter-ratings` fields as stubs, so their elements (`/web`) load
 * when a manifest uses them (`loadField`, `loadFieldsFor`). Small: import it in apps and bundles
 * that should load the field on demand.
 */

import { registerField } from '@stufftr/plugins/fields';

registerField({ id: 'stars', type: 'number', load: () => import('./web') });
registerField({ id: 'chapter-ratings', type: 'object', load: () => import('./web') });
