/**
 * @stufftr/web/render - The types `<str-render>` keeps while drawing: what it drew, one drawing
 * pass, and the detail of its `str-state-change`
 */

import type { RenderComponent } from '@stufftr/render/components';
import type { RenderRuntime, RepeatScope, StateChange } from '@stufftr/render/runtime';
import type { Spec } from '@stufftr/render/specTypes';

/** What a drawn element answers its events with: its spec element as last drawn */
export interface Drawn {
  component: RenderComponent;
  runtime: RenderRuntime;
  on: Readonly<Record<string, unknown>>;
  bindings: Readonly<Record<string, string>>;
  scope?: RepeatScope;
  listening: Set<string>;
  /** Properties as last set, to set only what changed */
  given: Map<string, unknown>;
}

/** One drawing pass, and where in the tree it is */
export interface Walk {
  spec: Spec;
  issues: string[];
  /** Tree keys drawn in this pass */
  seen: Set<string>;
  /** The state scope the elements are in */
  runtime: RenderRuntime;
  /** Inside a post: fields are bound by id */
  post: boolean;
  /** Element ids from the root down to here */
  ancestors: readonly string[];
}

/** The detail of `str-state-change`; `scope` is the tree key of a post or dashboard, '' the root */
export interface StateChangeDetail {
  changes: StateChange[];
  state: Record<string, unknown>;
  scope: string;
}
