/** <str-concord-bans>: who is banned from the community, and lifting a ban */

import { nameOf } from '@stufftr/chat';
import { css, html, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { ConcordSection } from './sectionElement';

@customElement('str-concord-bans')
export class StrConcordBans extends ConcordSection {
  static override styles = [
    ...ConcordSection.styles,
    css`
      ul {
        align-self: stretch;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: flex;
        align-items: center;
        gap: var(--str-space-2);
      }
      .name {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
      }
    `,
  ];

  _row(who: string, mayLift: boolean) {
    const m = this._m;
    return html`<li>
      <span class="name">${nameOf(who, this.context?.chat.nicknames())}</span>
      ${
        mayLift
          ? html`<button
              type="button"
              class="str-button str-small str-text"
              ?disabled=${this._busy}
              @click=${() => void this._change((manager, id) => manager.unban(id, who))}
            >
              ${m.unban}
            </button>`
          : nothing
      }
    </li>`;
  }

  override render() {
    const at = this._at;
    if (!at) return nothing;
    return html`${this._errorView()}
      <ul>${repeat(
        at.manager.banned(at.id),
        (who) => who,
        (who) => this._row(who, at.manager.person(at.id, who).mayBan)
      )}</ul>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-concord-bans': StrConcordBans;
  }
}
