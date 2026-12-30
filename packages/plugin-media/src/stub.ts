/**
 * @stufftr/plugin-media/stub - Registers the `media` field as a stub, so its input and view (`/web`) load
 * when a manifest uses it (`loadField`, `loadFieldsFor`). Small: import it in apps and bundles
 * that should load the field on demand.
 */

import { registerOutboxJobs } from '@stufftr/local/browser';
import { registerField } from '@stufftr/plugins/fields';
import { mediaConsent } from './consent';

registerField({
  id: 'media',
  type: 'string[]',
  consent: mediaConsent,
  load: () => import('./web'),
});

// Files that waited in the outbox upload on pages without a media field too (#467)
registerOutboxJobs({
  upload: async (...args) => (await import('./browser/uploadLater')).uploadPrepared(...args),
});
