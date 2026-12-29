/**
 * @stufftr/json-render-lit/web - `<json-render>`: draws a json-render spec with the custom
 * elements its `components` name (`createDrawing`). The app's actions run from `press` and
 * `submit` only, unless `gestures` says otherwise; `host` is what the app tells the spec, at
 * `/host`, where the spec can't write.
 */

import type { ActionHandler, ComputedFunction, Spec, ValidationFunction } from '@json-render/core';
import { css, html, LitElement } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { type Confirmation, createRuntime, type SpecRuntime, type StateChange } from '../runtime';
import {
  type ComponentLookup,
  detailValue,
  type JsonRenderComponent,
  knownProps,
} from './components';
import { createDrawing } from './drawing';
import { DEFAULT_DRAWING_MESSAGES, type DrawingMessages } from './drawingMessages';

/** Where `<json-render>` puts the app's `host` in the state */
export const HOST_PATH = '/host';

/** The events that may run the app's actions, unless `gestures` says otherwise */
export const DEFAULT_GESTURES: readonly string[] = ['press', 'submit'];

/** The detail of `json-render-state-change` */
export interface StateChangeDetail {
  changes: StateChange[];
  state: Record<string, unknown>;
}

/** The browser's own question */
const browserConfirm = async ({ title, message }: Confirmation): Promise<boolean> =>
  globalThis.confirm([title, message].filter(Boolean).join('\n\n'));

@customElement('json-render')
export class JsonRender extends LitElement {
  static override styles = css`
    :host {
      display: block;
    }
  `;

  /** The spec to draw; check one you didn't write first (`validateSpec` of `@json-render/core`) */
  @property({ attribute: false }) spec?: Spec;
  /** The component of each element type: by type, or a function */
  @property({ attribute: false }) components:
    | Readonly<Record<string, JsonRenderComponent>>
    | ComponentLookup = {};
  /** State merged over the spec's own at the start; set again, its keys are written */
  @property({ attribute: false }) state?: Record<string, unknown>;
  /** What the app tells the spec, read-only at `/host` */
  @property({ attribute: false }) host?: Record<string, unknown>;
  /** The app's actions by name */
  @property({ attribute: false }) handlers?: Record<string, ActionHandler>;
  /** Functions for `$computed` props */
  @property({ attribute: false }) functions?: Record<string, ComputedFunction>;
  /** Check functions for `checks`, beside json-render's */
  @property({ attribute: false }) checks?: Record<string, ValidationFunction>;
  @property({ attribute: false }) gestures: readonly string[] = DEFAULT_GESTURES;
  /** Asks the user before an action with `confirm` runs (default: the browser's own question) */
  @property({ attribute: false }) confirmAction: (confirmation: Confirmation) => Promise<boolean> =
    browserConfirm;
  @property({ attribute: false }) messages: Partial<DrawingMessages> = {};

  @state() _issues: string[] = [];
  @query('.body') _body?: HTMLElement;

  _runtime?: SpecRuntime;
  _unsubscribe?: () => void;
  _drawing = createDrawing<JsonRenderComponent>({
    component: (type) => this._component(type),
    tagName: (component) => component.tagName,
    properties: (component, resolved, { runtime, errors }) => {
      const props = knownProps(component, resolved.props);
      const context = { id: resolved.id, state: runtime.state(), errors };
      if (component.properties) return component.properties(props, context);
      return component.props.includes('errors') ? { ...props, errors } : props;
    },
    outputValue: (component, prop, event) =>
      component.outputValue ? component.outputValue(prop, event) : detailValue(prop, event),
    redraw: () => this.requestUpdate(),
    messages: () => ({ ...DEFAULT_DRAWING_MESSAGES, ...this.messages }),
  });

  /** The page's state, actions and checks (made with the spec) */
  get runtime(): SpecRuntime | undefined {
    return this._runtime;
  }

  _component(type: string): JsonRenderComponent | undefined {
    const { components } = this;
    if (typeof components === 'function') return components(type);
    return Object.hasOwn(components, type) ? components[type] : undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this._runtime && !this._unsubscribe) this._listen(this._runtime);
  }

  override disconnectedCallback(): void {
    this._stop();
    super.disconnectedCallback();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    const restart = ['spec', 'handlers', 'functions', 'checks', 'gestures'];
    if (!this._runtime || restart.some((name) => changed.has(name))) {
      this._start();
      return;
    }
    if (changed.has('host')) this._runtime.setHost(this.host ?? {});
    if (changed.has('state'))
      for (const [key, value] of Object.entries(this.state ?? {}))
        this._runtime.set(`/${key}`, value);
  }

  _start(): void {
    this._stop();
    this._drawing.reset();
    this._runtime = createRuntime(this.spec, {
      hostPath: HOST_PATH,
      gestures: this.gestures,
      confirm: (confirmation) => this.confirmAction(confirmation),
      ...(this.state ? { state: this.state } : {}),
      ...(this.host ? { host: this.host } : {}),
      ...(this.handlers ? { handlers: this.handlers } : {}),
      ...(this.functions ? { functions: this.functions } : {}),
      ...(this.checks ? { checks: this.checks } : {}),
    });
    this._listen(this._runtime);
  }

  _stop(): void {
    this._unsubscribe?.();
    this._unsubscribe = undefined;
  }

  _listen(runtime: SpecRuntime): void {
    this._unsubscribe = runtime.subscribe((changes) => {
      this.requestUpdate();
      this.dispatchEvent(
        new CustomEvent<StateChangeDetail>('json-render-state-change', {
          detail: { changes, state: runtime.state() },
          bubbles: true,
          composed: true,
        })
      );
    });
  }

  override render() {
    return html`<div class="body" part="body"></div>
      ${this._issues.map((issue) => html`<p part="issue" role="alert">${issue}</p>`)}`;
  }

  override updated(): void {
    if (!this._body || !this._runtime) return;
    if (!this.spec) {
      this._body.replaceChildren();
      return;
    }
    const issues = this._drawing.draw(this._body, this.spec, this._runtime);
    if (issues.join('\n') !== this._issues.join('\n')) this._issues = issues;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'json-render': JsonRender;
  }
}
