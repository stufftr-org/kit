/**
 * @stufftr/plugin-payment/stub - Registers the `payment` field as a stub, so its input and view (`/web`) load
 * when a manifest uses it (`loadField`, `loadFieldsFor`), and "Zap" in posts' menu. Small: import it in apps and bundles
 * that should load the field on demand.
 */

import { registerField } from '@stufftr/plugins/fields';
import './zapMenuItem';

registerField({ id: 'payment', type: 'string', load: () => import('./web') });
