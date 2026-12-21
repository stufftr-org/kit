/**
 * <str-event-data>: an event's data: `facts` (who, what, where), its `tags`, `json` and
 * `signature`; what isn't given isn't shown. Parts: `button`.
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import './copy';
import { DEFAULT_EVENT_DATA_MESSAGES, type EventDataMessages } from './eventDataMessages';
import { eventDataStyles } from './eventDataStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_EVENT_DATA_MESSAGES, type EventDataMessages } from './eventDataMessages';

export interface EventFact {
  label: string;
  value: string | readonly string[];
  /** Shown as code, e.g. an id */
  code?: boolean;
  /** The text of a button that copies it */
  copy?: string;
}

@customElement('str-event-data')
export class StrEventData extends StrElement {
  static override styles = [...strStyles, eventDataStyles];

  @property({ attribute: false }) facts: readonly EventFact[] = [];
  @property({ attribute: false }) tags: readonly (readonly string[])[] = [];
  @property() json = '';
  @property() signature = '';
  @property({ attribute: false }) messages?: Partial<EventDataMessages>;

  _fact({ label, value, code, copy }: EventFact) {
    const text = (t: string) => (code ? html`<code>${t}</code>` : t);
    return html`<dt>${label}</dt>
      <dd>
        ${typeof value === 'string' ? text(value) : html`<ul>${value.map((v) => html`<li>${text(v)}</li>`)}</ul>`}
        ${
          copy && typeof value === 'string'
            ? html`<str-copy exportparts="button" .text=${value} .label=${copy}></str-copy>`
            : nothing
        }
      </dd>`;
  }

  override render() {
    const m = { ...DEFAULT_EVENT_DATA_MESSAGES, ...this.messages };
    return html`<dl>${this.facts.map((fact) => this._fact(fact))}</dl>
      ${
        this.tags.length > 0
          ? html`<h4>${m.tags}</h4>
              <table>
                ${this.tags.map(
                  (tag) => html`<tr>${tag.map((part) => html`<td><code>${part}</code></td>`)}</tr>`
                )}
              </table>`
          : nothing
      }
      ${
        this.json
          ? html`<h4>
                ${m.json}
                <str-copy exportparts="button" .text=${this.json} .label=${m.copyJson}></str-copy>
              </h4>
              <pre class="str-code">${this.json}</pre>`
          : nothing
      }
      ${
        this.signature
          ? html`<h4>${m.signature}</h4>
              <code class="sig">${this.signature}</code>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-event-data': StrEventData;
  }
}
