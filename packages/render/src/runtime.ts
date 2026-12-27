/**
 * @stufftr/render - The renderer's state and actions (#692): json-render-lit's runtime with
 * stufftr's rules.
 *
 * The host's context is read-only state under `/host` (`mode`, `user`, `signedIn`, `screen`,
 * `event`, `space`): only the app sets it (`setHost`); a spec's actions and bindings can't write there.
 * Actions other than the built-in ones (`publish`, registered actions) run only from a gesture
 * (`submit`, `press`), never from `change` or other events. A spec's regular expressions are
 * checked before they run (`safePattern`).
 */

import type { Spec, StateModel } from '@json-render/core';
import {
  createRuntime as createSpecRuntime,
  isAtHost,
  type SpecRuntime,
  type RuntimeOptions as SpecRuntimeOptions,
  startState,
} from '@stufftr/json-render-lit/runtime';
import { guardedChecks, SAFE_PATTERN, safePattern } from './safePattern';

export {
  ACTION_REFUSED,
  type Confirmation,
  MAX_PROPAGATION,
  type RepeatScope,
  resolvePushed,
  type StateChange,
} from '@stufftr/json-render-lit/runtime';

/** The host's context, read-only for specs at `/host` */
export interface HostState {
  /** A post's form, the form of a post being edited, or a post shown */
  mode?: 'compose' | 'edit' | 'view';
  user?: { pubkey: string };
  signedIn?: boolean;
  screen?: { width: number; height: number };
  /** It is drawn inside an app or another page, whose look and title are its own */
  embedded?: boolean;
  /**
   * The post being viewed: entity pages filter their lists by it. `links`: its addresses (every
   * version), ids and `i` values, what posts linking it link (`hostEventOf` of `@stufftr/posts`);
   * `private`: it is in a private space, so it is the reader's own (`privateState`); `value`: a
   * page that isn't published yet, as a field linking it takes it (a venue)
   */
  event?: { address?: string; id?: string; links?: string[]; private?: boolean; value?: unknown };
  /**
   * The group space the page runs in: what it keeps in `community` goes there (`persist`,
   * #713). Without one, such values fall back to the user's private space or this device
   */
  space?: { id: string; name: string };
  [key: string]: unknown;
}

/** Where the host's context is in the state */
export const HOST_PATH = '/host';

/** Events an action other than the built-in ones may run from: the user's own gestures */
export const GESTURES: readonly string[] = ['press', 'submit'];

export interface RuntimeOptions
  extends Omit<SpecRuntimeOptions, 'host' | 'hostPath' | 'gestures' | 'prepareChecks'> {
  /** The host's context, at `/host` */
  host?: HostState;
}

export type RenderRuntime = SpecRuntime<HostState>;

/** Whether a JSON Pointer is the host's context, inside it, or the whole state */
export const isHostPath = (path: string): boolean => isAtHost(path, HOST_PATH);

/**
 * The state a spec starts with: its own `state`, with `state` merged over it at the top level;
 * `host` is always the host's, never the spec's
 */
export const initialState = (
  spec: Spec | undefined,
  state: StateModel = {},
  host: HostState = {}
): StateModel => startState(spec, { state, host, hostPath: HOST_PATH });

export const createRuntime = (
  spec: Spec | undefined,
  options: RuntimeOptions = {}
): RenderRuntime =>
  createSpecRuntime(spec, {
    ...options,
    hostPath: HOST_PATH,
    gestures: GESTURES,
    checks: { [SAFE_PATTERN]: safePattern, ...options.checks },
    prepareChecks: guardedChecks,
  });
