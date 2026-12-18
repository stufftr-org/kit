/**
 * <str-dashboard>: a page of components as data (#458, ADR-0016, ADR-0022), given inline
 * (`.dashboard`, or JSON in the attribute) or published (`address`: `30078:…` or `naddr1…`).
 *
 * It places the components registered on the page (`@stufftr/plugins/components`), sets their
 * inputs, and keeps the state they share; each component loads its own data. Fires
 * `str-dashboard-change` (detail `{ state }`) when the state changed. `.messages`
 * (`DashboardMessages`) overrides its text. Parts: `container`, `message`.
 */

import {
  type Dashboard,
  type DashboardNode,
  type LoadedDashboard,
  loadDashboard,
} from '@stufftr/manifest/dashboard';
import { fetchDashboard, resolveDashboard } from '@stufftr/manifest/dashboardEvents';
import {
  boundInput,
  type DashboardState,
  isVisible,
  type Propagation,
  propagated,
  startState,
  withValue,
} from '@stufftr/manifest/dashboardState';
import {
  type Component,
  getComponent,
  loadComponent,
  onComponentsChange,
} from '@stufftr/plugins/components';
import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { ref } from 'lit/directives/ref.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import './components';
import { type DashboardMessages, DEFAULT_DASHBOARD_MESSAGES } from './dashboardMessages';
import { placeComponent } from './dashboardNode';

export { type DashboardMessages, DEFAULT_DASHBOARD_MESSAGES } from './dashboardMessages';

/** The components a tree names, each once */
const componentIds = (node: DashboardNode | undefined): string[] =>
  node
    ? [...new Set([node.component, ...(node.children ?? []).flatMap((c) => componentIds(c))])]
    : [];

@customElement('str-dashboard')
export class StrDashboard extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        min-width: 0;
      }
    `,
  ];

  /** The dashboard itself, as published JSON (it is checked: `loadDashboard`) */
  @property({ type: Object }) dashboard?: Dashboard;
  /** A published dashboard's address */
  @property() address = '';
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<DashboardMessages>;

  @state() _loaded?: LoadedDashboard;
  @state() _status: 'loading' | 'ready' | 'missing' = 'loading';
  @state() _state: DashboardState = {};
  _run?: Propagation;
  _loads = 0;
  // Components that loaded, or could not be, by id
  _settled = new Set<string>();
  _stop: (() => void)[] = [];

  /** The values the components share now */
  get state(): DashboardState {
    return this._state;
  }

  private get _m(): DashboardMessages {
    return { ...DEFAULT_DASHBOARD_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const update = () => this.requestUpdate();
    const registered = () => void this._loadComponents();
    window.addEventListener('resize', update);
    this._stop = [
      () => window.removeEventListener('resize', update),
      onKnownPublicKeyChange(update),
      onComponentsChange(registered),
    ];
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const stop of this._stop.splice(0)) stop();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('dashboard') || changed.has('address')) void this._load();
  }

  async _load(): Promise<void> {
    const load = ++this._loads;
    const { dashboard, address, relays } = this;
    if (!dashboard && !address) {
      this._show(undefined);
      return;
    }
    const given = dashboard && loadDashboard(dashboard);
    // Given whole: shown at once, so an editor's preview doesn't blink
    if (given && !given.dashboard?.extends) return this._show(given);
    this._status = 'loading';
    const found = await (given
      ? resolveDashboard(given, { relays })
      : fetchDashboard(address, { relays })
    ).catch(() => undefined);
    if (load === this._loads) this._show(found);
  }

  _show(loaded: LoadedDashboard | undefined): void {
    this._loaded = loaded;
    this._status = loaded?.dashboard?.root ? 'ready' : 'missing';
    this._state = loaded?.dashboard ? startState(loaded.dashboard) : {};
    this._run = undefined;
    void this._loadComponents();
  }

  /** Loads the elements of the components placed; each shows as soon as it can */
  async _loadComponents(): Promise<void> {
    const ids = componentIds(this._loaded?.dashboard?.root);
    await Promise.all(
      ids.map(async (id) => {
        await loadComponent(id).catch(() => undefined);
        this._settled.add(id);
        this.requestUpdate();
      })
    );
  }

  _onOutput(key: string, value: unknown): void {
    const dashboard = this._loaded?.dashboard;
    if (!dashboard) return;
    const next = withValue(dashboard, this._state, key, value);
    if (next === this._state) return;
    const run = propagated(this._run, performance.now());
    if (!run) {
      console.warn(`[stufftr] Dashboard "${dashboard.id}": "${key}" changes in a loop; stopped.`);
      return;
    }
    this._run = run;
    this._state = next;
    this.dispatchEvent(new CustomEvent('str-dashboard-change', { detail: { state: next } }));
  }

  _message(node: DashboardNode, text: string, tone = ''): TemplateResult {
    return html`<p class="str-message ${tone}" part="message" slot=${ifDefined(node.slot)}>${text}</p>`;
  }

  _usable(node: DashboardNode): Component | TemplateResult {
    const id = node.component;
    const component = getComponent(id);
    if (component?.tagName && customElements.get(component.tagName)) return component;
    if (!this._settled.has(id)) {
      return html`<div class="str-loading" slot=${ifDefined(node.slot)} role="status">
        ${this._m.loading}
      </div>`;
    }
    return component
      ? this._message(node, this._m.componentFailed(id), 'str-error')
      : this._message(node, this._m.unknownComponent(id));
  }

  // A hidden node leaves its place in the list, so the others keep their elements
  _renderNode(node: DashboardNode): TemplateResult | typeof nothing {
    const context = {
      screen: { width: window.innerWidth, height: window.innerHeight },
      user: { pubkey: knownPublicKey() },
    };
    if (!isVisible(node, this._state, context)) return nothing;
    const component = this._usable(node);
    if (!('id' in component)) return component;
    const place = (element?: Element) => {
      if (!element) return;
      const input = boundInput(node, this._state);
      placeComponent(element, component, input, node.output ?? {}, (key, value) =>
        this._onOutput(key, value)
      );
    };
    const tag = unsafeStatic(component.tagName ?? '');
    return staticHtml`<${tag} slot=${ifDefined(node.slot)} ${ref(place)}
      >${(node.children ?? []).map((child) => this._renderNode(child))}</${tag}>`;
  }

  override render() {
    const root = this._loaded?.dashboard?.root;
    if (this._status === 'loading') {
      return html`<div class="str-loading" role="status">${this._m.loading}</div>`;
    }
    if (!root) return html`<p class="str-message" part="message">${this._m.notFound}</p>`;
    return html`<div part="container">${this._renderNode(root)}</div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-dashboard': StrDashboard;
  }
}
