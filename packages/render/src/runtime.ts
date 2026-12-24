/**
 * @stufftr/render - The renderer's state and actions, without a UI framework (#692): the state
 * store, json-render's built-in actions (`setState`, `pushState`, `removeState`, `validateForm`),
 * the app's action handlers, and field validation (`checks`). `<str-render>` (`/web`) draws the
 * elements on top of it; another renderer could too.
 *
 * The host's context is read-only state under `/host` (`mode`, `user`, `signedIn`, `screen`,
 * `event`, `space`): only the app sets it (`setHost`); a spec's actions and bindings can't write there.
 * Actions other than the built-in ones (`publish`, registered actions) run only from a gesture
 * (`submit`, `press`), never from `change` or other events.
 */

import {
  type ActionBinding,
  type ActionHandler,
  type ComputedFunction,
  createStateStore,
  executeAction,
  getByPath,
  type PropResolutionContext,
  resolveAction,
  resolveActionParam,
  runValidation,
  type Spec,
  type StateModel,
  type StateStore,
  type ValidationConfig,
  type ValidationFunction,
  type ValidationResult,
} from '@json-render/core';
import { guardedChecks, SAFE_PATTERN, safePattern } from './safePattern';

/** Where an element is: inside a `repeat`, its item, index and the item's state path */
export interface RepeatScope {
  item: unknown;
  index: number;
  basePath: string;
}

/** A confirmation an action asks for before it runs (`confirm` on its binding) */
export interface Confirmation {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'danger';
  /** Shown as it is below the message, e.g. the events an action would sign */
  detail?: string;
}

/** The host's context, read-only for specs at `/host` */
export interface HostState {
  /** A post's form, the form of a post being edited, or a post shown */
  mode?: 'compose' | 'edit' | 'view';
  user?: { pubkey: string };
  signedIn?: boolean;
  screen?: { width: number; height: number };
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
export const GESTURES: readonly string[] = ['submit', 'press'];

/** More state changes than this in one go are a loop of components answering each other */
export const MAX_PROPAGATION = 100;
/** A pause this long (ms) ends a run of changes */
const PAUSE_MS = 50;

export interface RuntimeOptions {
  /** State merged over the spec's own `state` (not `host`: that's `options.host`) */
  state?: StateModel;
  /** The host's context, at `/host` */
  host?: HostState;
  /** Handlers of the catalog's actions by name (`publish`, registered actions) */
  handlers?: Record<string, ActionHandler>;
  /** Functions for `$computed` props */
  functions?: Record<string, ComputedFunction>;
  /** Check functions for `checks`, beside json-render's (e.g. `rule`) */
  checks?: Record<string, ValidationFunction>;
  /** Asks the user to confirm an action; resolves to whether they did. Default: confirmed */
  confirm?: (confirmation: Confirmation) => Promise<boolean>;
  /**
   * Asked before a handler's action runs (not a built-in one), after the spec's own `confirm`:
   * `own` when the app's own control started it (a `StrPost`'s Publish, a call of the app's), so
   * the app can ask the user itself when a control the spec drew did (review on #705). Resolves
   * to whether it runs; a rejection is the action's error
   */
  guard?: (action: string, own: boolean) => Promise<boolean>;
  /** The time now in ms, for the loop guard (default `Date.now`) */
  now?: () => number;
}

/** One state change */
export interface StateChange {
  path: string;
  value: unknown;
}

export interface RenderRuntime {
  readonly store: StateStore;
  /** The state now */
  state: () => StateModel;
  /**
   * Sets the value at a state path (a JSON Pointer) for the spec or a component, telling
   * subscribers. False when it was refused: a path under `/host`, or a run of more than
   * `MAX_PROPAGATION` changes without a pause (a loop)
   */
  set: (path: string, value: unknown) => boolean;
  /** Sets the host's context at `/host` (the app only) */
  setHost: (host: HostState) => void;
  /** The context for resolving props and conditions, in a repeat's scope or not */
  context: (scope?: RepeatScope) => PropResolutionContext;
  /**
   * Runs an element's action binding (its params resolved in `scope`), for its element's event
   * `trigger`. An action other than the built-in ones is refused unless `trigger` is a gesture
   * (`GESTURES`); a direct call without `trigger` is the app's own and isn't checked. `own`: the
   * element is the app's own control for it (a `StrPost`'s Publish), told to `options.guard`
   */
  execute: (
    binding: ActionBinding,
    scope?: RepeatScope,
    trigger?: string,
    own?: boolean
  ) => Promise<void>;
  /** Registers a field's checks under its state path (for `validateForm` and `validateAll`) */
  registerField: (path: string, config: ValidationConfig) => () => void;
  /** Checks the field at `path` now */
  validate: (path: string) => ValidationResult | undefined;
  /** Checks every registered field; the result of each, by path */
  validateAll: () => { valid: boolean; errors: Record<string, string[]> };
  /** The last result of each checked field, by path */
  results: () => Readonly<Record<string, ValidationResult>>;
  /** Calls `listener` with the changes after the state changed */
  subscribe: (listener: (changes: StateChange[]) => void) => () => void;
}

/** How many actions one press may run, `onSuccess` and `onError` chains included */
const MAX_STEPS = 64;

let ids = 0;
const newId = (): string => `${Date.now().toString(36)}-${(++ids).toString(36)}`;

/** `pushState`'s value: `{ "$state": path }` read from state, `"$id"` a new id, at any depth */
export function resolvePushed(value: unknown, get: (path: string) => unknown): unknown {
  if (value === '$id') return newId();
  if (Array.isArray(value)) return value.map((item) => resolvePushed(item, get));
  if (value === null || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 1 && typeof record.$state === 'string') return get(record.$state);
  if (keys.length === 1 && '$id' in record) return newId();
  return Object.fromEntries(keys.map((key) => [key, resolvePushed(record[key], get)]));
}

/**
 * Whether a JSON Pointer is the host's context, inside it, or the whole state.
 * Read the way json-render parses paths: the leading slash is optional (`host/space` is `/host/space`)
 * and `~1`, `~0` are unescaped in each segment.
 */
export const isHostPath = (path: string): boolean => {
  if (path === '' || path === '/') return true;
  const first = (path.startsWith('/') ? path.slice(1) : path).split('/')[0] ?? '';
  return first.replace(/~1/g, '/').replace(/~0/g, '~') === HOST_PATH.slice(1);
};

const withoutHost = (state: StateModel = {}): StateModel =>
  Object.fromEntries(Object.entries(state).filter(([key]) => key !== 'host'));

/**
 * The state a spec starts with: its own `state`, with `state` merged over it at the top level;
 * `host` is always the host's, never the spec's
 */
export const initialState = (
  spec: Spec | undefined,
  state: StateModel = {},
  host: HostState = {}
): StateModel => ({
  ...withoutHost(spec?.state),
  ...withoutHost(state),
  host,
});

/** The `name` of the error of an action refused: not from a gesture, or without a handler */
export const ACTION_REFUSED = 'ActionRefused';

const refused = (message: string): Error =>
  Object.assign(new Error(message), { name: ACTION_REFUSED });

export function createRuntime(spec: Spec | undefined, options: RuntimeOptions = {}): RenderRuntime {
  const store = createStateStore(initialState(spec, options.state, options.host));
  const listeners = new Set<(changes: StateChange[]) => void>();
  const fields = new Map<string, ValidationConfig>();
  const now = options.now ?? Date.now;
  let results: Record<string, ValidationResult> = {};
  /** The current run of changes without a pause, for the loop guard */
  let run: { count: number; at: number } | undefined;

  const write = (path: string, value: unknown): void => {
    const before = store.getSnapshot();
    store.set(path, value);
    if (store.getSnapshot() === before) return;
    for (const listener of [...listeners]) listener([{ path, value }]);
  };

  const set = (path: string, value: unknown): boolean => {
    if (isHostPath(path)) return false;
    const at = now();
    const count = run && at - run.at < PAUSE_MS ? run.count + 1 : 1;
    if (count > MAX_PROPAGATION) return false;
    run = { count, at };
    write(path, value);
    return true;
  };

  const context = (scope?: RepeatScope): PropResolutionContext => ({
    stateModel: store.getSnapshot(),
    ...(options.functions ? { functions: options.functions } : {}),
    ...(scope
      ? { repeatItem: scope.item, repeatIndex: scope.index, repeatBasePath: scope.basePath }
      : {}),
  });

  const validate = (path: string): ValidationResult | undefined => {
    const config = fields.get(path);
    if (!config) return undefined;
    const result = runValidation(config, {
      value: getByPath(store.getSnapshot(), path),
      stateModel: store.getSnapshot(),
      customFunctions: { [SAFE_PATTERN]: safePattern, ...options.checks },
    });
    results = { ...results, [path]: result };
    return result;
  };

  const validateAll = () => {
    const errors: Record<string, string[]> = {};
    for (const path of fields.keys()) {
      const result = validate(path);
      if (result && !result.valid) errors[path] = result.errors;
    }
    return { valid: Object.keys(errors).length === 0, errors };
  };

  const listAt = (path: string): unknown[] => {
    const value = store.get(path);
    return Array.isArray(value) ? value : [];
  };

  /** json-render's built-in actions by name, each given its resolved params */
  const builtIns: Record<string, (params: Record<string, unknown>, path?: string) => void> = {
    setState: (params, path) => {
      if (path) set(path, params.value);
    },
    pushState: (params, path) => {
      if (!path) return;
      set(path, [...listAt(path), resolvePushed(params.value, store.get)]);
      if (typeof params.clearStatePath === 'string') set(params.clearStatePath, '');
    },
    removeState: (params, path) => {
      if (path && typeof params.index === 'number') {
        set(
          path,
          listAt(path).filter((_, at) => at !== params.index)
        );
      }
    },
    validateForm: (_params, path) => set(path ?? '/formValidation', validateAll()),
  };

  /** Runs a built-in action; false when `name` isn't one */
  const builtIn = (name: string, params: Record<string, unknown>): boolean => {
    const action = Object.hasOwn(builtIns, name) ? builtIns[name] : undefined;
    if (!action) return false;
    action(params, typeof params.statePath === 'string' ? params.statePath : undefined);
    return true;
  };

  type Budget = { remaining: number; limit: number; reported: boolean };

  /**
   * Runs a binding; `gesture`: whether the press or submit that started it allows any action;
   * `budget`: the steps left to the chain it belongs to (each `execute` starts its own, so chains
   * that overlap while one awaits a handler or a confirmation don't reset each other's)
   */
  const perform = async (
    binding: ActionBinding,
    gesture: boolean,
    budget: Budget,
    own: boolean
  ): Promise<void> => {
    const resolved = resolveAction(binding, store.getSnapshot());
    if (builtIn(resolved.action, resolved.params)) return;
    if (!gesture) {
      throw refused(`"${resolved.action}" runs only from a press or a submit`);
    }
    const handler = options.handlers?.[resolved.action];
    if (!handler) throw refused(`No handler for the action "${resolved.action}"`);
    if (resolved.confirm && options.confirm && !(await options.confirm(resolved.confirm))) return;
    if (options.guard && !(await options.guard(resolved.action, own))) return;
    await executeAction({
      action: { ...resolved, stepBudget: budget },
      handler,
      maxSteps: MAX_STEPS,
      setState: (path, value) => {
        set(path, value);
      },
      executeAction: (next) => perform(next, gesture, budget, own),
    });
  };

  return {
    store,
    state: () => store.getSnapshot(),
    set,
    setHost: (host) => write(HOST_PATH, host),
    context,
    execute: async (binding, scope, trigger, own = trigger === undefined) => {
      const budget: Budget = { remaining: MAX_STEPS, limit: MAX_STEPS, reported: false };
      const ctx = context(scope);
      const params = binding.params
        ? Object.fromEntries(
            Object.entries(binding.params).map(([key, value]) => [
              key,
              resolveActionParam(value, ctx),
            ])
          )
        : undefined;
      const gesture = trigger === undefined || GESTURES.includes(trigger);
      await perform(params ? { ...binding, params } : binding, gesture, budget, own);
    },
    registerField: (path, given) => {
      // A spec's regular expressions are checked before they run (Q24 on #698)
      const config = guardedChecks(given);
      fields.set(path, config);
      return () => {
        if (fields.get(path) === config) fields.delete(path);
      };
    },
    validate,
    validateAll,
    results: () => results,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
