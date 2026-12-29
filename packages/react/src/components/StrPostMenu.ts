import { strComponent } from '@stufftr/ui/react';
import type { NostrPostMenu } from '@stufftr/web/post-menu';
import { withRegistry } from './registry';

const EVENTS = { onDeleted: 'str-post-deleted' } as const;

/** A post’s ⋯ menu */
export const StrPostMenu = /* @__PURE__ */ strComponent<NostrPostMenu, typeof EVENTS>(
  'str-post-menu',
  withRegistry(() => import('@stufftr/web/post-menu')),
  EVENTS
);
