/**
 * @stufftr/plugin-spec/stub - Registers the `spec` field as a stub, so its input and view (`/web`)
 * load when a manifest uses it (`loadField`, `loadFieldsFor`). Small: import it in apps and bundles
 * that should load the field on demand.
 */

import { registerField } from '@stufftr/plugins/fields';

registerField({ id: 'spec', type: 'object[]', load: () => import('./web') });
