/**
 * @stufftr/web/render - <str-render>: draws a json-render spec with stufftr's components (#692).
 * The drawing (elements, properties, slots, events, actions) is json-render-lit's, with
 * stufftr's part in `renderDrawing.ts` (#732); state, visibility, repeat and actions are
 * json-render's (`@json-render/core`), through `createRuntime`.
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
import type { Envelope } from '@stufftr/manifest/envelope';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { publishPost } from '@stufftr/posts';
import type {
  ComponentLookup,
  ManifestRelaysContext,
  RenderMode,
} from '@stufftr/render/components';
import { ruleCheck } from '@stufftr/render/post';
import {
  type Confirmation,
  createRuntime,
  type HostState,
  type RenderRuntime,
} from '@stufftr/render/runtime';
import { postValues } from '@stufftr/render/scopes';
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
import { renderDrawing } from './renderDrawing';
import { DEFAULT_RENDER_MESSAGES, type RenderMessages } from './renderMessages';
import { confirmPart, issuesPart, unsavedPart } from './renderParts';
import { keepRenderState } from './renderPersist';
import { type PublishRun, runPublish, warnStandards } from './renderPost';
import { namedRelays, relaysAskPart } from './renderRelays';
import { renderStyles } from './renderStyles';
import './fieldFrame';
import { defaultLookup } from './lookup';
import type { StateChangeDetail } from './renderTypes';
import './waitingPosts';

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
  /**
   * The post types a page places inline, by element id (`inlineParts` of
   * `@stufftr/manifest/postTypePart`, from `loadForRender`'s `merged`): each is a form (#799)
   */
  @property({ attribute: false }) postTypes?: Readonly<Record<string, Envelope>>;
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
  _drawing = renderDrawing(this);
  _unsubscribes: Array<() => void> = [];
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

  /** Drawn elements by their place in the tree */
  get _elements(): ReadonlyMap<string, Element> {
    return this._drawing.elements;
  }

  /**
   * What it drew, with each element's id in the spec: for an editor that marks them. Several with
   * one id when it is repeated; not those a field or a form on the page draws itself
   */
  drawnElements(): { id: string; element: Element }[] {
    return [...this._elements.values()].flatMap((element) => {
      const id = this._drawing.idOf(element);
      return id === undefined ? [] : [{ id, element }];
    });
  }

  /** The root scope's runtime: its state store, actions and validation (created with the spec) */
  get runtime(): RenderRuntime | undefined {
    return this._runtime;
  }

  /** The runtime of the post or dashboard drawn at a tree key (as in `str-state-change`) */
  scopeRuntime(key: string): RenderRuntime | undefined {
    return key === '' ? this._runtime : this._drawing.scopes.get(key);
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
      for (const runtime of [this._runtime, ...this._drawing.scopes.values()])
        runtime.setHost(this.host ?? {});
    }
    if (changed.has('state') && this.state) {
      for (const [key, value] of Object.entries(this.state)) this._runtime.set(`/${key}`, value);
    }
  }

  _stop(): void {
    for (const unsubscribe of this._unsubscribes) unsubscribe();
    this._unsubscribes = [];
    this._drawing.dropScopes();
  }

  _start(): void {
    this._stop();
    this._drawing.reset();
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
    const issues = this._drawing.draw(body, spec, this._runtime);
    if (issues.join('\n') !== this._issues.join('\n')) this._issues = issues;
    const asked = [...this._asking];
    if (asked.join('\n') !== this._askedRelays.join('\n')) this._askedRelays = asked;
  }

  /** The relays the spec names: used or not, by the reader's device, and those to ask about */
  get _namedRelays(): ManifestRelaysContext {
    return namedRelays(this);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-render': StrRender;
  }
}
