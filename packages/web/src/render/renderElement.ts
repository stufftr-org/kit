/**
 * @stufftr/web/render - <str-render>: draws a json-render spec with stufftr's components (#692).
 * Each element becomes the custom element its type's component names, with its resolved props
 * set as properties (or attributes, where the component says so); `children` and named `slots`
 * are placed inside it (`slot` attribute); a bound prop is written back when the component's
 * event for it comes; `on` runs actions. State, visibility, repeat and actions are json-render's
 * (`@json-render/core`), through `createRuntime`.
 *
 * Every `StrPost` and `StrDashboard` (a component with `scope`) has its own state; inside a
 * post, a field is bound by its id to `/post/<id>`. The host's context is read-only at `/host`
 * (`host` property). Actions other than the built-in ones run only from a press or a submit. A
 * `StrPost`'s `submit` publishes it unless its `on.submit` says otherwise (#695): the root post's
 * fields are the loader's field list (`post`); publishing goes through `publisher`.
 */

import { sameValue } from '@stufftr/core/helpers/json';
import { onManifestRelaysChange } from '@stufftr/local/browser';
import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { publishPost } from '@stufftr/posts';
import {
  type ComponentLookup,
  type ManifestRelaysContext,
  outputValue,
  type RenderComponent,
  type RenderMode,
} from '@stufftr/render/components';
import { ruleCheck } from '@stufftr/render/post';
import { type Placed, resolveElement } from '@stufftr/render/resolve';
import {
  type Confirmation,
  createRuntime,
  type HostState,
  type RenderRuntime,
} from '@stufftr/render/runtime';
import { MAX_SPEC_DEPTH, postValues } from '@stufftr/render/scopes';
import type {
  ActionHandler,
  ComputedFunction,
  Spec,
  ValidationFunction,
} from '@stufftr/render/specTypes';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { composeLinkedHandler } from './composeLinked';
import type { Publisher, PublishSettings } from './postEvents';
import { askedPublish } from './publishGuard';
import { placeNodes } from './renderDom';
import { type Failures, withFailure, withoutFailure } from './renderFailures';
import { DEFAULT_RENDER_MESSAGES, type RenderMessages } from './renderMessages';
import { confirmPart, issuesPart, unsavedPart } from './renderParts';
import { groupKept, keepRenderState } from './renderPersist';
import {
  eventBindings,
  loadedField,
  type PublishRun,
  runPublish,
  warnStandards,
} from './renderPost';
import { type PropertiesContext, setElementProperties } from './renderProperties';
import { namedRelays, relaysAskPart } from './renderRelays';
import { renderStyles } from './renderStyles';
import { markPlaced } from './siteRelays';
import './fieldFrame';
import { defaultLookup } from './lookup';
import type { Drawn, StateChangeDetail, Walk } from './renderTypes';
import { childNodes, innerWalk, readyTag } from './renderWalk';

@customElement('str-render')
export class StrRender extends StrElement {
  static override styles = [...strStyles, renderStyles];

  /** The spec to draw (a manifest's body, picked and checked by the loader) */
  @property({ attribute: false }) spec?: Spec;
  /** State merged over the spec's own at the start */
  @property({ attribute: false }) state?: Record<string, unknown>;
  /** The host's context, read-only for the spec at `/host` (`mode`, `user`, `signedIn`, …) */
  @property({ attribute: false }) host?: HostState;
  /**
   * `false`: the relays the spec names aren't used, here and in the posts and pages inside it
   * (attribute `manifest-relays="false"`); unset, `/host/manifestRelays` or the root element's (#705)
   */
  @property({ attribute: 'manifest-relays', converter: { fromAttribute: (v) => v !== 'false' } })
  manifestRelays?: boolean;
  /** The component of each element type (default: `defaultLookup()`) */
  @property({ attribute: false }) components?: ComponentLookup;
  /** Handlers of the catalog's actions by name */
  @property({ attribute: false }) handlers?: Record<string, ActionHandler>;
  /** Functions for `$computed` props */
  @property({ attribute: false }) functions?: Record<string, ComputedFunction>;
  /** Check functions for `checks` beside json-render's (`rule`, …) */
  @property({ attribute: false }) checks?: Record<string, ValidationFunction>;
  @property({ attribute: false }) messages: Partial<RenderMessages> = {};
  /** The root post as headless code reads it (`loadForRender`'s `post`): its fields and rules */
  @property({ attribute: false }) post?: NostrPostManifest;
  /** What publishing the root post may produce (`loadForRender`'s `output`) */
  @property({ attribute: false }) output?: ActionOutput;
  /** Where the root state is kept, by pointer (`mergePersist`: the manifest's, the app's over it) */
  @property({ attribute: false }) persist?: Readonly<Record<string, string>>;
  /** The page it's kept for: the manifest's address, else its id (`persistKey`); its name */
  @property({ attribute: false }) keepPage?: { key: string; name?: string };
  /** How posts publish: relays, the manifest's address, an edited post's `d` tag, … */
  @property({ attribute: false }) publishing: PublishSettings = {};
  /** Publishes a post's values (default `publishPost`) */
  @property({ attribute: false }) publisher: Publisher = publishPost;

  @state() _issues: string[] = [];
  @state() _confirming?: { confirmation: Confirmation; answer: (yes: boolean) => void };
  @query('.body') _body?: HTMLElement;

  _runtime?: RenderRuntime;
  /** State scopes of posts and dashboards inside the spec, by tree key */
  _scopes = new Map<string, RenderRuntime>();
  _unsubscribes: Array<() => void> = [];
  /** Drawn elements by their place in the tree */
  _elements = new Map<string, Element>();
  _drawn = new WeakMap<Element, Drawn>();
  _loading = new Set<string>();
  _loopReported = false;
  /** Actions that failed since the spec was set */
  _failures: Failures = new Map();
  /** The kept values that couldn't be saved, by key: what the reader is told (#705) */
  @state() _unsaved = new Map<string, string>();
  /** Relays the spec names that the reader hasn't answered (device set to ask, #705) */
  @state() _askedRelays: readonly string[] = [];
  _asking = new Set<string>();
  _relaysStop?: () => void;
  /** Field errors publishing reported, per post scope */
  _postErrors = new WeakMap<RenderRuntime, Readonly<Record<string, string>>>();

  get _m(): RenderMessages {
    return { ...DEFAULT_RENDER_MESSAGES, ...this.messages };
  }

  /** The root scope's runtime: its state store, actions and validation (created with the spec) */
  get runtime(): RenderRuntime | undefined {
    return this._runtime;
  }

  /** The runtime of the post or dashboard drawn at a tree key (as in `str-state-change`) */
  scopeRuntime(key: string): RenderRuntime | undefined {
    return key === '' ? this._runtime : this._scopes.get(key);
  }

  override disconnectedCallback(): void {
    this._stop();
    this._relaysStop?.();
    super.disconnectedCallback();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._relaysStop = onManifestRelaysChange(() => this.requestUpdate());
    if (this._runtime && this._unsubscribes.length === 0) this._start();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    const restart = ['spec', 'handlers', 'checks', 'functions', 'post'];
    // What is kept, and where: a new object with the same content keeps the runtime and its state
    const keeping = (['persist', 'keepPage'] as const).some(
      (name) => changed.has(name) && !sameValue(changed.get(name), this[name])
    );
    if (keeping || restart.some((name) => changed.has(name)) || !this._runtime) {
      this._start();
      return;
    }
    // An equal one is no change: an element that draws again on this one's changes gives a new
    // object each time, and would never stop
    if (changed.has('host') && !sameValue(changed.get('host'), this.host)) {
      for (const runtime of [this._runtime, ...this._scopes.values()])
        runtime.setHost(this.host ?? {});
    }
    if (changed.has('state') && this.state) {
      for (const [key, value] of Object.entries(this.state)) this._runtime.set(`/${key}`, value);
    }
  }

  _stop(): void {
    for (const unsubscribe of this._unsubscribes) unsubscribe();
    this._unsubscribes = [];
    this._scopes.clear();
  }

  _start(): void {
    this._stop();
    this._elements.clear();
    this._failures = new Map();
    this._loopReported = false;
    this._runtime = this._createRuntime(this.state, () => `/${this.spec?.root ?? ''}`, this.post);
    this._listen(this._runtime, '');
    this._unsaved = new Map();
    const keeping = keepRenderState(
      this._runtime,
      this.persist,
      this.keepPage,
      this._m,
      (entry, error) => {
        const unsaved = new Map(this._unsaved);
        if (error) unsaved.set(entry.key, this._m.unsaved(entry.label, error.message));
        else unsaved.delete(entry.key);
        this._unsaved = unsaved;
      }
    );
    if (keeping) this._unsubscribes.push(keeping);
  }

  /** A scope's runtime; a post's `publish` publishes the post of the element at `elementKey` */
  _createRuntime(
    stateModel?: Record<string, unknown>,
    elementKey?: () => string,
    post?: NostrPostManifest
  ): RenderRuntime {
    const holder: { runtime?: RenderRuntime } = {};
    const asked = askedPublish(this, elementKey);
    const publish: ActionHandler = () =>
      holder.runtime
        ? runPublish({
            ...this._publishRun(holder.runtime, post, elementKey),
            agreed: asked.start(),
          })
        : undefined;
    const checks = { ...(post ? { rule: ruleCheck(post) } : {}), ...this.checks };
    holder.runtime = createRuntime(this.spec, {
      ...(stateModel ? { state: stateModel } : {}),
      host: this.host ?? {},
      handlers: {
        publish,
        composeLinked: composeLinkedHandler(
          this,
          () => this.host,
          () => postValues(holder)
        ),
        ...this.handlers,
      },
      ...(this.functions ? { functions: this.functions } : {}),
      checks,
      confirm: (confirmation) => this._confirm(confirmation),
      guard: asked.guard,
    });
    return holder.runtime;
  }

  /** Tells the root post's element what its values would publish that the NIPs don't define */
  _warnStandards(): void {
    const { post, spec, _runtime: runtime } = this;
    if (!post || !spec || !runtime || this._mode === 'view') return;
    warnStandards(this._elements.get(`/${spec.root}`), post, runtime, this.publishing.format);
  }

  _publishRun(
    runtime: RenderRuntime,
    post?: NostrPostManifest,
    elementKey?: () => string
  ): PublishRun {
    return {
      runtime,
      post,
      output: post === this.post ? this.output : undefined,
      manifestRelays: this._namedRelays,
      settings: this.publishing,
      publisher: this.publisher,
      element: elementKey ? this._elements.get(elementKey()) : undefined,
      messages: this._m,
      confirm: (confirmation) => this._confirm(confirmation),
      showErrors: (errors) => {
        this._postErrors.set(runtime, errors);
        this.requestUpdate();
      },
    };
  }

  _listen(runtime: RenderRuntime, scope: string): void {
    this._unsubscribes.push(
      runtime.subscribe((changes) => {
        this.requestUpdate();
        if (runtime === this._runtime) this._warnStandards();
        this.dispatchEvent(
          new CustomEvent<StateChangeDetail>('str-state-change', {
            detail: { changes, state: runtime.state(), scope },
            bubbles: true,
            composed: true,
          })
        );
      })
    );
  }

  get _mode(): RenderMode {
    const mode = this.host?.mode;
    return mode === 'edit' || mode === 'view' ? mode : 'compose';
  }

  get _lookup(): ComponentLookup {
    return this.components ?? defaultLookup();
  }

  override render() {
    const c = this._confirming;
    return html`${relaysAskPart(this._askedRelays, this._m)}
      <div class="body" part="container"></div>
      ${unsavedPart([...this._unsaved.values()])} ${issuesPart(this._issues)}
      ${c ? confirmPart(c.confirmation, this._m, (yes) => this._answer(yes)) : nothing}`;
  }

  /** Confirmations waiting while another is shown, in the order they were asked */
  _waiting: Array<{ confirmation: Confirmation; answer: (yes: boolean) => void }> = [];

  /** Asks the user in a dialog, after one that is open; resolves to whether they confirmed */
  _confirm(confirmation: Confirmation): Promise<boolean> {
    return new Promise<boolean>((answer) => {
      if (this._confirming) this._waiting.push({ confirmation, answer });
      else this._confirming = { confirmation, answer };
    });
  }

  _answer(yes: boolean): void {
    const c = this._confirming;
    this._confirming = this._waiting.shift();
    c?.answer(yes);
  }

  override updated(): void {
    const body = this._body;
    const spec = this.spec;
    if (!body || !spec || !this._runtime) return;
    this._asking = new Set();
    const walk: Walk = {
      spec,
      issues: [],
      seen: new Set(),
      runtime: this._runtime,
      post: false,
      ancestors: [],
    };
    const root = this._node(walk, { id: spec.root, key: spec.root }, '');
    this._place(body, root ? [root] : []);
    for (const key of [...this._elements.keys()])
      if (!walk.seen.has(key)) this._elements.delete(key);
    for (const key of [...this._scopes.keys()]) if (!walk.seen.has(key)) this._scopes.delete(key);
    const issues = [
      ...walk.issues,
      ...this._failures.values(),
      ...(this._loopReported ? [this._m.loopStopped] : []),
    ];
    if (issues.join('\n') !== this._issues.join('\n')) this._issues = issues;
    const asked = [...this._asking];
    if (asked.join('\n') !== this._askedRelays.join('\n')) this._askedRelays = asked;
  }

  /**
   * The element drawn for `placed` under `parent` (a tree path), or none. Drawing is tolerant
   * (Q24 on #698): specs aren't checked here, so an element whose props its component can't take
   * is left out with an issue, and the others are drawn
   */
  _node(walk: Walk, placed: Placed, parent: string): Element | undefined {
    if (walk.ancestors.includes(placed.id) || walk.ancestors.length >= MAX_SPEC_DEPTH) {
      walk.issues.push(this._m.tooDeep(placed.id));
      return undefined;
    }
    try {
      return this._drawNode(walk, placed, parent);
    } catch (error) {
      walk.issues.push(
        this._m.elementFailed(placed.id, error instanceof Error ? error.message : String(error))
      );
      return undefined;
    }
  }

  _drawNode(walk: Walk, placed: Placed, parent: string): Element | undefined {
    const component = this._componentOf(walk, placed.id);
    if (!component) return undefined;
    const { runtime } = walk;
    const field = walk.post && component.field === true;
    const resolved = resolveElement(
      walk.spec,
      placed.id,
      runtime.context(placed.scope),
      placed.scope,
      {
        field,
      }
    );
    const tag = resolved && readyTag(this, component);
    if (!resolved || !tag) return undefined;
    const key = `${parent}/${placed.key}`;
    walk.seen.add(key);
    const element = this._elementAt(key, tag);
    const before = this._drawn.get(element);
    const drawn: Drawn = {
      component,
      runtime,
      on: (resolved.element.on ?? {}) as Record<string, unknown>,
      bindings: resolved.bindings,
      ...(placed.scope ? { scope: placed.scope } : {}),
      listening: before?.listening ?? new Set(),
      given: before?.given ?? new Map(),
    };
    this._drawn.set(element, drawn);
    this._listenTo(element, drawn);
    // The root post's fields are the loader's (a group's with its rows)
    const root = field && runtime === this._runtime;
    setElementProperties(element, drawn, resolved, this._context(runtime, root, placed.id));
    // A field's children are its own (a group draws its rows)
    const inner = component.field ? undefined : innerWalk(this, walk, component, placed, key);
    this._place(element, inner ? childNodes(this, inner, resolved, key) : []);
    return element;
  }

  /** What setting an element's properties needs: the mode, the post, its refusals, the field */
  _context(runtime: RenderRuntime, root: boolean | undefined, id: string): PropertiesContext {
    const loaded = root ? loadedField(this.post, id) : undefined;
    const refused = this._postErrors.get(runtime);
    return {
      mode: this._mode,
      ...(this.post ? { post: this.post } : {}),
      ...(refused ? { refused } : {}),
      ...(loaded ? { field: loaded } : {}),
      manifestRelays: this._namedRelays,
      kept: groupKept(this.persist),
    };
  }

  /** The relays the spec names: used or not, by the reader's device, and those to ask about */
  get _namedRelays(): ManifestRelaysContext {
    return namedRelays(this);
  }

  /** The component of an element's type, unless it isn't drawn in this mode; an unknown type is an issue */
  _componentOf(walk: Walk, id: string): RenderComponent | undefined {
    const type = walk.spec.elements[id]?.type;
    if (type === undefined) return undefined;
    const component = this._lookup(type);
    if (!component) walk.issues.push(this._m.unknownType(type));
    // A feed or an agenda has no part in composing a post
    return component?.viewOnly && this._mode === 'compose' ? undefined : component;
  }

  /** The element drawn at `key` before, or a new one when there was none or another tag */
  _elementAt(key: string, tag: string): Element {
    const element = this._elements.get(key);
    if (element && element.localName === tag) return element;
    const created = document.createElement(tag);
    markPlaced(created);
    this._elements.set(key, created);
    return created;
  }

  /** Puts `nodes` in `parent` in order, removing the elements drawn there before and not now */
  _place(parent: Element, nodes: Element[]): void {
    placeNodes(parent, nodes, (child) => this._drawn.has(child));
  }

  /** Listens once for each DOM event the component's events and outputs come with */
  _listenTo(element: Element, drawn: Drawn): void {
    for (const type of new Set(Object.values(drawn.component.events))) {
      if (drawn.listening.has(type)) continue;
      drawn.listening.add(type);
      element.addEventListener(type, (event) => this._handle(element, type, event));
    }
  }

  _handle(element: Element, type: string, event: Event): void {
    const drawn = this._drawn.get(element);
    // Not one that bubbled up from an element inside it
    if (!drawn || event.target !== element) return;
    const { runtime } = drawn;
    for (const [name, eventType] of Object.entries(drawn.component.events)) {
      if (eventType !== type) continue;
      const path = drawn.bindings[name];
      if (path !== undefined) this._write(runtime, path, outputValue(drawn.component, name, event));
      for (const binding of eventBindings(drawn.component, drawn.on, name)) {
        // A post's own Publish is its `submit`; any other control the spec draws is asked about
        const own = name === 'submit' && drawn.component.scope === 'post';
        const key = `${name} ${binding.action} ${drawn.scope?.basePath ?? ''}`;
        const say = (message: string) => this._m.actionFailed(binding.action, message);
        this._failures = withoutFailure(this._failures, key);
        void runtime.execute(binding, drawn.scope, name, own).catch((error: unknown) => {
          this._failures = withFailure(this._failures, key, error, say);
          this.requestUpdate();
        });
      }
    }
  }

  /** Writes a bound value back and checks it; a refused write (a loop) is reported once */
  _write(runtime: RenderRuntime, path: string, value: unknown): void {
    if (!runtime.set(path, value) && !this._loopReported) {
      this._loopReported = !path.startsWith('/host');
      this.requestUpdate();
    }
    runtime.validate(path);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-render': StrRender;
  }
}
