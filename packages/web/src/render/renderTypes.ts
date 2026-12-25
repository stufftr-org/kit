/** @stufftr/web/render - The detail of `<str-render>`'s `str-state-change` */

import type { StateChange } from '@stufftr/render/runtime';

/** `scope` is the tree key of a post or dashboard, '' the root */
export interface StateChangeDetail {
  changes: StateChange[];
  state: Record<string, unknown>;
  scope: string;
}
