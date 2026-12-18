/**
 * <str-dashboard-composer>: a dashboard written as raw JSON (#458, #670): checked while typing
 * against the format and the components registered on the page, with a live preview. `.dashboard`
 * or `address` starts from one. Publish signs and publishes it (`relays`, default the user's) and
 * fires `str-post-published` (detail: the event); without `auto-publish` it fires `str-post-submit`
 * (detail `{ event, dashboard }`) for the app to publish. `str-post-form-change` (detail
 * `{ dashboard, issues }`) follows every change. Parts: `container`, `input`, `error`, `button`,
 * `primary`, `content`.
 */

import {
  type Dashboard,
  type LoadedDashboard,
  loadDashboardJson,
} from '@stufftr/manifest/dashboard';
import { dashboardToEvent, fetchDashboard } from '@stufftr/manifest/dashboardEvents';
import { findJsonObject } from '@stufftr/manifest/formJson';
import { getComponent, onComponentsChange } from '@stufftr/plugins/components';
import { signedInPubkey } from '@stufftr/posts';
import { signAndPublish } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import './dashboard';
import { dashboardComposerStyles } from './dashboardComposerStyles';
import {
  type DashboardComposerMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
} from './dashboardMessages';

export {
  type DashboardComposerMessages,
  type DashboardMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
  DEFAULT_DASHBOARD_MESSAGES,
} from './dashboardMessages';

const EXAMPLE: Dashboard = {
  format: 2,
  id: 'my-page',
  version: '1.0.0',
  metadata: { name: 'My page' },
  state: { topic: { type: 'string' } },
  root: {
    component: 'str-split',
    children: [
      {
        component: 'str-combo',
        slot: 'start',
        input: { label: 'Topic', single: true, options: ['music', 'art'] },
        output: { value: 'topic' },
      },
      {
        component: 'str-feed',
        slot: 'end',
        input: { kinds: [1], limit: 10, tags: { t: { $bind: 'topic' } } },
      },
    ],
  },
};

const textOf = (dashboard: Dashboard): string => JSON.stringify(dashboard, null, 2);

/** How long typing pauses before the text is checked and previewed (ms) */
const CHECK_DELAY = 300;

type Checked = LoadedDashboard & { problem?: string };

/** The text's dashboard and what's wrong with it; prose around the JSON is ignored */
function check(text: string): Checked {
  const found = findJsonObject(text);
  if (!found.success) return { issues: [], problem: found.error.message };
  return loadDashboardJson(JSON.stringify(found.data), { component: getComponent });
}

@customElement('str-dashboard-composer')
export class StrDashboardComposer extends StrElement {
  static override styles = [...strStyles, dashboardComposerStyles];

  /** Starts from this dashboard */
  @property({ type: Object }) dashboard?: Dashboard;
  /** Starts from a published one (`30078:…`, `naddr1…`) */
  @property() address = '';
  @property({ type: Boolean, attribute: 'auto-publish' }) autoPublish = false;
  @property() pubkey?: string;
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<DashboardComposerMessages>;

  @state() _text = textOf(EXAMPLE);
  @state() _checked: Checked = check(this._text);
  @state() _busy = false;
  @state() _notice?: { text: string; tone: 'success' | 'error' };
  _timer?: ReturnType<typeof setTimeout>;
  _stop?: () => void;

  private get _m(): DashboardComposerMessages {
    return { ...DEFAULT_DASHBOARD_COMPOSER_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onComponentsChange(() => this._check());
    this._check();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._timer);
    this._stop?.();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('dashboard') && this.dashboard) this._setText(textOf(this.dashboard));
    if (changed.has('address') && this.address) void this._open(this.address);
  }

  async _open(address: string): Promise<void> {
    const found = await fetchDashboard(address, { relays: this.relays }).catch(() => undefined);
    if (address !== this.address) return;
    if (found?.dashboard) this._setText(textOf(found.dashboard));
    else this._notice = { text: this._m.notFound, tone: 'error' };
  }

  _setText(text: string): void {
    this._text = text;
    this._notice = undefined;
    this._check();
  }

  _onInput(e: InputEvent): void {
    this._text = (e.target as HTMLTextAreaElement).value;
    this._notice = undefined;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this._check(), CHECK_DELAY);
  }

  _check(): void {
    clearTimeout(this._timer);
    this._checked = check(this._text);
    const { dashboard, issues } = this._checked;
    this.dispatchEvent(
      new CustomEvent('str-post-form-change', {
        detail: { dashboard, issues },
        bubbles: true,
        composed: true,
      })
    );
  }

  _emit(name: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  async _publish(): Promise<void> {
    this._check();
    const { dashboard } = this._checked;
    // As written: keys this version doesn't know are kept
    const written = findJsonObject(this._text);
    if (!dashboard || !written.success || this._busy) return;
    this._busy = true;
    this._notice = undefined;
    try {
      const pubkey = await signedInPubkey(this.pubkey, this.autoPublish);
      if (!pubkey) throw new Error(this._m.signIn);
      const event = dashboardToEvent(written.data as Dashboard, pubkey);
      if (!this.autoPublish) return this._emit('str-post-submit', { event, dashboard });
      const { signedEvent, publishResults } = await signAndPublish(event, this.relays);
      if (publishResults.success === 0) throw new Error(this._m.failed);
      this._notice = { text: this._m.published, tone: 'success' };
      this._emit('str-post-published', signedEvent);
    } catch (error) {
      const text = error instanceof Error ? error.message : this._m.failed;
      this._notice = { text, tone: 'error' };
      this._emit('str-post-error', { message: text });
    } finally {
      this._busy = false;
    }
  }

  _renderIssues(m: DashboardComposerMessages) {
    const { issues, problem } = this._checked;
    if (problem) {
      return html`<p class="str-message str-error" part="error">${m.notJson(problem)}</p>`;
    }
    if (issues.length === 0) return html`<p class="str-hint">${m.noIssues}</p>`;
    const tone = issues.some((i) => i.severity === 'fatal') ? 'str-error' : 'str-warning';
    return html`<div class="str-message ${tone}" part="error">
      <strong>${m.issues(issues.length)}</strong>
      <ul>
        ${issues.map((issue) => html`<li>${m.issue(issue)}</li>`)}
      </ul>
    </div>`;
  }

  override render() {
    const m = this._m;
    const { dashboard } = this._checked;
    return html`<div class="composer" part="container">
      <div class="str-field">
        <label class="str-label" for="json">${m.json}</label>
        <textarea
          id="json"
          class="str-input"
          part="input"
          spellcheck="false"
          autocomplete="off"
          aria-describedby="hint issues"
          .value=${this._text}
          @input=${this._onInput}
        ></textarea>
        <span class="str-hint" id="hint">${m.hint}</span>
        <div id="issues" role="status">${this._renderIssues(m)}</div>
        ${
          this._notice
            ? html`<p class="str-message str-${this._notice.tone}" role="alert">${this._notice.text}</p>`
            : nothing
        }
        <div class="actions">
          <button
            type="button"
            class="str-button str-filled"
            part="button primary"
            ?disabled=${!dashboard || this._busy}
            @click=${this._publish}
          >${this._busy ? m.publishing : m.publish}</button>
          <button
            type="button"
            class="str-button str-text"
            part="button"
            ?disabled=${!dashboard}
            @click=${() => {
              const found = findJsonObject(this._text);
              if (found.success) this._setText(JSON.stringify(found.data, null, 2));
            }}
          >${m.format}</button>
        </div>
      </div>
      <section aria-label=${m.preview} part="content">
        <h3 class="str-label">${m.preview}</h3>
        ${
          dashboard
            ? html`<str-dashboard .dashboard=${dashboard} .relays=${this.relays} .messages=${m}></str-dashboard>`
            : html`<p class="str-hint">${m.noPreview}</p>`
        }
      </section>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-dashboard-composer': StrDashboardComposer;
  }
}
