/**
 * @stufftr/json-render-lit - The state and actions of a spec, without a UI framework: the state
 * store, json-render's built-in actions (`setState`, `pushState`, `removeState`, `validateForm`),
 * the app's action handlers, and field validation (`checks`). The elements (`/web`) are drawn on
 * top of it; another renderer could be too.
 *
 * Two limits an app may set, for specs it didn't write: `hostPath`, a part of the state only the
 * app writes, and `gestures`, the events that may run the app's actions. And values a component
 * gives out for a few others only (`keepPrivate`): the rest of the spec sees `true` for one.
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

/** More state changes than this in one go are a loop of components answering each other */
export const MAX_PROPAGATION = 100;
/** A pause this long (ms) ends a run of changes */
const PAUSE_MS = 50;

export interface RuntimeOptions {
  /** State merged over the spec's own `state` (not at `hostPath`: that's `host`) */
  state?: StateModel;
  /**
   * Where the app keeps what specs read and never write, a key at the top of the state (`/host`):
   * actions and bindings writing there are refused, and the spec's own state there is ignored.
   * Without it, a spec may write anywhere
   */
  hostPath?: string;
  /** The app's values at `hostPath` */
  host?: StateModel;
  /**
   * The element events that may run the app's actions (`['press', 'submit']`), so a spec can't
   * run one from a `change`; the built-in ones run from any. Without it, every event may
   */
  gestures?: readonly string[];
  /** Handlers of the app's actions by name */
  handlers?: Record<string, ActionHandler>;
  /** Functions for `$computed` props */
  functions?: Record<string, ComputedFunction>;
  /** Check functions for `checks`, beside json-render's */
  checks?: Record<string, ValidationFunction>;
  /** A field's checks as they may run, e.g. with its regular expressions looked at first */
  prepareChecks?: (config: ValidationConfig) => ValidationConfig;
  /** Asks the user to confirm an action; resolves to whether they did. Default: confirmed */
  confirm?: (confirmation: Confirmation) => Promise<boolean>;
  /**
   * Asked before a handler's action runs (not a built-in one), after the spec's own `confirm`:
   * `own` when the app's own control started it (or a call of the app's), so the app can ask the
   * user itself when a control the spec drew did. Resolves to whether it runs; a rejection is the
   * action's error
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

export interface SpecRuntime<Host extends StateModel = StateModel> {
  readonly store: StateStore;
  /** The state now, as the spec may see it: `true` for each value at a private path */
  state: () => StateModel;
  /**
   * Sets the value at a state path (a JSON Pointer) for the spec or a component, telling
   * subscribers. False when it was refused: a path under `hostPath`, or a run of more than
   * `MAX_PROPAGATION` changes without a pause (a loop)
   */
  set: (path: string, value: unknown) => boolean;
  /** Whether only the app writes at a state path (`hostPath`) */
  isReadOnly: (path: string) => boolean;
  /** Sets the app's values at `hostPath` (the app only); nothing without a `hostPath` */
  setHost: (host: Host) => void;
  /**
   * The context for resolving props and conditions, in a repeat's scope or not, from `state`;
   * `whole`: with the private values, for a prop of a component that takes them
   */
  context: (scope?: RepeatScope, whole?: boolean) => PropResolutionContext;
  /**
   * What is at this state path from now on is only for components that take private values: all
   * else a spec can do with it (props, conditions, templates, copying, actions, checks) sees `true`,
   * so it can tell that something is there and not what. For good, whatever is written there
   */
  keepPrivate: (path: string) => void;
  /** The private paths */
  privatePaths: () => readonly string[];
  /** Whether a state path is private, inside such a path or around one */
  isPrivate: (path: string) => boolean;
  /** Calls `listener` when a path became private; returns the stop */
  onPrivate: (listener: (path: string) => void) => () => void;
  /**
   * Runs an element's action binding (its params resolved in `scope`), for its element's event
   * `trigger`. An action other than the built-in ones is refused unless `trigger` is one of
   * `gestures`; a direct call without `trigger` is the app's own and isn't checked. `own`: the
   * element is the app's own control for it, told to `options.guard`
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
 * Whether a JSON Pointer is `hostPath`, inside it, or the whole state. Read the way json-render
 * parses paths: the leading slash is optional (`host/space` is `/host/space`) and `~1`, `~0` are
 * unescaped in each segment.
 */
export const isAtHost = (path: string, hostPath: string): boolean => {
  if (path === '' || path === '/') return true;
  const first = (path.startsWith('/') ? path.slice(1) : path).split('/')[0] ?? '';
  return first.replace(/~1/g, '/').replace(/~0/g, '~') === hostPath.slice(1);
};

/** A path's segments, read as json-render reads it (the leading slash optional, `~1`, `~0`) */
const segments = (path: string): string[] =>
  (path.startsWith('/') ? path.slice(1) : path)
    .split('/')
    .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));

/** A list's position is read loosely there: `1x` is `1` */
const sameSegment = (a: string | undefined, b: string): boolean =>
  a === b || (a !== undefined && Number.parseInt(a, 10) === Number.parseInt(b, 10));

/**
 * Whether reading `path` reads anything at `prefix`: it is `prefix`, inside it, or around it
 * (`/host` holds `/host/user`; the whole state, `''` or `/`, holds everything)
 */
export const overlaps = (path: string, prefix: string): boolean => {
  if (path === '' || path === '/') return true;
  const at = segments(path);
  const of = segments(prefix);
  return at.slice(0, of.length).every((segment, i) => sameSegment(of[i], segment));
};

const isEmpty = (value: unknown): boolean =>
  value === undefined || value === null || value === false || value === '';

/** `state` with `true` for each value at `paths` */
function withoutValues(state: StateModel, paths: ReadonlySet<string>): StateModel {
  const seen = createStateStore(state);
  for (const path of paths) if (!isEmpty(seen.get(path))) seen.set(path, true);
  return seen.getSnapshot();
}

/**
 * The state a spec starts with: its own `state`, with the app's merged over it at the top level;
 * what is at `hostPath` is always the app's `host`, never the spec's
 */
export const startState = (
  spec: Spec | undefined,
  options: Pick<RuntimeOptions, 'state' | 'host' | 'hostPath'> = {}
): StateModel => {
  const state = { ...spec?.state, ...options.state };
  if (options.hostPath === undefined) return state;
  return { ...state, [options.hostPath.slice(1)]: options.host ?? {} };
};

/** The `name` of the error of an action refused: not from one of `gestures`, or without a handler */
export const ACTION_REFUSED = 'ActionRefused';

const refused = (message: string): Error =>
  Object.assign(new Error(message), { name: ACTION_REFUSED });

export function createRuntime(spec: Spec | undefined, options: RuntimeOptions = {}): SpecRuntime {
  const store = createStateStore(startState(spec, options));
  const { hostPath, gestures } = options;
  const listeners = new Set<(changes: StateChange[]) => void>();
  const fields = new Map<string, ValidationConfig>();
  const now = options.now ?? Date.now;
  let results: Record<string, ValidationResult> = {};
  /** The current run of changes without a pause, for the loop guard */
  let run: { count: number; at: number } | undefined;

  const privates = new Set<string>();
  const privateListeners = new Set<(path: string) => void>();
  /** The state without private values, made once per state and number of private paths */
  let seen: { of: StateModel; count: number; state: StateModel } | undefined;
  const visible = (): StateModel => {
    const of = store.getSnapshot();
    if (privates.size === 0) return of;
    if (seen?.of !== of || seen.count !== privates.size)
      seen = { of, count: privates.size, state: withoutValues(of, privates) };
    return seen.state;
  };
  const read = (path: string): unknown => getByPath(visible(), path);

  const write = (path: string, value: unknown): void => {
    const before = store.getSnapshot();
    store.set(path, value);
    if (store.getSnapshot() === before) return;
    for (const listener of [...listeners]) listener([{ path, value }]);
  };

  const isReadOnly = (path: string): boolean => hostPath !== undefined && isAtHost(path, hostPath);

  const set = (path: string, value: unknown): boolean => {
    if (isReadOnly(path)) return false;
    const at = now();
    const count = run && at - run.at < PAUSE_MS ? run.count + 1 : 1;
    if (count > MAX_PROPAGATION) return false;
    run = { count, at };
    write(path, value);
    return true;
  };

  const context = (scope?: RepeatScope, whole = false): PropResolutionContext => ({
    stateModel: whole ? store.getSnapshot() : visible(),
    ...(options.functions ? { functions: options.functions } : {}),
    ...(scope
      ? { repeatItem: scope.item, repeatIndex: scope.index, repeatBasePath: scope.basePath }
      : {}),
  });

  const validate = (path: string): ValidationResult | undefined => {
    const config = fields.get(path);
    if (!config) return undefined;
    const result = runValidation(config, {
      value: read(path),
      stateModel: visible(),
      customFunctions: { ...options.checks },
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
    const value = read(path);
    return Array.isArray(value) ? value : [];
  };

  /** json-render's built-in actions by name, each given its resolved params */
  const builtIns: Record<string, (params: Record<string, unknown>, path?: string) => void> = {
    setState: (params, path) => {
      if (path) set(path, params.value);
    },
    pushState: (params, path) => {
      if (!path) return;
      set(path, [...listAt(path), resolvePushed(params.value, read)]);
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
   * Runs a binding; `gesture`: whether the event that started it allows any action;
   * `budget`: the steps left to the chain it belongs to (each `execute` starts its own, so chains
   * that overlap while one awaits a handler or a confirmation don't reset each other's)
   */
  const perform = async (
    binding: ActionBinding,
    gesture: boolean,
    budget: Budget,
    own: boolean
  ): Promise<void> => {
    const resolved = resolveAction(binding, visible());
    if (builtIn(resolved.action, resolved.params)) return;
    if (!gesture) {
      throw refused(
        `"${resolved.action}" runs only from ${(gestures ?? []).map((g) => `a ${g}`).join(' or ')}`
      );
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
    state: visible,
    set,
    isReadOnly,
    setHost: (host) => {
      if (hostPath !== undefined) write(hostPath, host);
    },
    context,
    keepPrivate: (path) => {
      if (privates.has(path)) return;
      privates.add(path);
      for (const listener of [...privateListeners]) listener(path);
    },
    privatePaths: () => [...privates],
    isPrivate: (path) => [...privates].some((other) => overlaps(path, other)),
    onPrivate: (listener) => {
      privateListeners.add(listener);
      return () => privateListeners.delete(listener);
    },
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
      const gesture = trigger === undefined || !gestures || gestures.includes(trigger);
      await perform(params ? { ...binding, params } : binding, gesture, budget, own);
    },
    registerField: (path, given) => {
      const config = options.prepareChecks?.(given) ?? given;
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
