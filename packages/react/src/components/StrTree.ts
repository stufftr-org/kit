import { strComponent } from '@stufftr/ui/react';
import type { StrTree as StrTreeElement } from '@stufftr/ui/web/tree';

const EVENTS = {
  onSelect: 'str-select',
  onFold: 'str-fold',
  onAdd: 'str-tree-add',
  onAction: 'str-tree-action',
} as const;

/** Items in a tree, one picked */
export const StrTree = /* @__PURE__ */ strComponent<StrTreeElement, typeof EVENTS>(
  'str-tree',
  () => import('@stufftr/ui/web/tree'),
  EVENTS
);
