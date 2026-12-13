/**
 * @stufftr/list/stub - Registers the `list` field as a stub: its data now, its input and view
 * (`/web`) when a manifest uses it (`loadField`, `loadFieldsFor`). Small: import it in apps
 * and bundles that should load the field on demand.
 */

import { registerField } from '@stufftr/plugins/fields';
import { listFieldPlugin } from './listField';

registerField({ ...listFieldPlugin, load: () => import('./web') });
