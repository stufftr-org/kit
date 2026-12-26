import { strComponent } from '@stufftr/ui/react';
import type { NostrPostFields } from '@stufftr/web/fields';
import { withRegistry } from './registry';

const EVENTS = { onChange: 'change' } as const;

/** A manifest’s fields as a form that doesn’t publish */
export const StrPostFields = /* @__PURE__ */ strComponent<NostrPostFields, typeof EVENTS>(
  'str-post-fields',
  withRegistry(() => import('@stufftr/web/fields')),
  EVENTS
);
