/**
 * <str-concord-invites>: the invite links the user made for a community, to copy and withdraw, and
 * a new one. The chat's Details show it to who may invite or has such links; `.context` comes from there.
 */

import '@stufftr/ui/web/confirm-dialog';
import '@stufftr/ui/web/copy';
import '@stufftr/ui/web/prompt-dialog';
import { css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import type { CommunityInvite } from '../managers';
import { ConcordSection } from './sectionElement';

const dateOf = (seconds: number): string =>
  new Date(seconds * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' });

@customElement('str-concord-invites')
export class StrConcordInvites extends ConcordSection {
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
        flex-wrap: wrap;
        align-items: center;
        gap: var(--str-space-2);
        padding-block: var(--str-space-2);
        border-bottom: 1px solid var(--str-color-outline-variant);
      }
      .name {
        flex: 1;
        min-width: 8rem;
        overflow-wrap: anywhere;
      }
    `,
  ];

  @state() _isNaming = false;
  @state() _withdrawing?: string;

  async _create(label: string): Promise<void> {
    this._isNaming = false;
    await this._change((manager, id) => manager.invite(id, label.trim() || undefined));
  }

  async _withdraw(invite: string): Promise<void> {
    this._withdrawing = undefined;
    await this._change((manager) => manager.withdraw(invite));
  }

  _row({ id, url, createdAt, label }: CommunityInvite) {
    const m = this._m;
    return html`<li>
      <div class="name">
        <div>${label || m.invite}</div>
        <div class="str-hint">${m.madeOn(dateOf(createdAt))}</div>
      </div>
      <str-copy .text=${url} label=${m.copyLink}></str-copy>
      <button
        type="button"
        class="str-button str-small str-text"
        ?disabled=${this._busy}
        @click=${() => {
          this._withdrawing = id;
        }}
      >
        ${m.withdraw}
      </button>
    </li>`;
  }

  override render() {
    const { _at: at, _m: m, _withdrawing: withdrawing } = this;
    const invites = at?.manager.invites(at.id) ?? [];
    return html`${this._errorView()}
      ${
        invites.length > 0
          ? html`<ul>${repeat(
              invites,
              (i) => i.id,
              (i) => this._row(i)
            )}</ul>`
          : nothing
      }
      ${
        at?.manager.rights(at.id).invite
          ? html`<button
              type="button"
              class="str-button str-small"
              ?disabled=${this._busy}
              @click=${() => {
                this._isNaming = true;
              }}
            >
              ${m.newInvite}
            </button>`
          : nothing
      }
      ${
        this._isNaming
          ? html`<str-prompt-dialog
              open
              heading=${m.newInvite}
              label=${m.inviteName}
              hint=${m.inviteNameHint}
              confirm-label=${m.create}
              cancel-label=${m.cancel}
              @str-submit=${(e: CustomEvent<{ value: string }>) => void this._create(e.detail.value)}
              @str-cancel=${() => {
                this._isNaming = false;
              }}
            ></str-prompt-dialog>`
          : nothing
      }
      ${
        withdrawing
          ? html`<str-confirm-dialog
              open
              variant="danger"
              message=${m.withdrawConfirm}
              confirm-label=${m.withdraw}
              cancel-label=${m.cancel}
              @str-confirm=${() => void this._withdraw(withdrawing)}
              @str-cancel=${() => {
                this._withdrawing = undefined;
              }}
            ></str-confirm-dialog>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-concord-invites': StrConcordInvites;
  }
}
