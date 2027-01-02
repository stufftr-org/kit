import { strComponent } from '@stufftr/ui/react';
import type { StrAppNav as StrAppNavElement } from '@stufftr/web/app-nav';
import { withRegistry } from './registry';

const EVENTS = {
  onOpen: 'str-menu-open',
  onSelect: 'str-menu-select',
  onFold: 'str-menu-fold',
  onAction: 'str-menu-action',
  onPin: 'str-menu-pin',
  onFound: 'str-menu-found',
} as const;

/** An app’s menu, made from its manifests */
export const StrAppNav = /* @__PURE__ */ strComponent<StrAppNavElement, typeof EVENTS>(
  'str-app-nav',
  withRegistry(() => import('@stufftr/web/app-nav')),
  EVENTS
);
