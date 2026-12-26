import { strComponent } from '@stufftr/ui/react';
import type { NostrDryRunPublish } from '@stufftr/web/dry-run-publish';
import { withRegistry } from './registry';

const EVENTS = { onPublished: 'dry-run-published' } as const;

/** Publishes what test mode kept back */
export const StrDryRunPublish = /* @__PURE__ */ strComponent<NostrDryRunPublish, typeof EVENTS>(
  'str-dry-run-publish',
  withRegistry(() => import('@stufftr/web/dry-run-publish')),
  EVENTS
);
