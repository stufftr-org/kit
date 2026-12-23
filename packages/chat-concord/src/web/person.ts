/**
 * <str-concord-person>: what a moderator does about somebody: their roles, removing and banning
 * them. In a message's Details only the ban, of its author. `.context` comes from the chat's Details.
 */

import '@stufftr/ui/web/confirm-dialog';
import '@stufftr/ui/web/tick-list';
import type { TickItem } from '@stufftr/ui/web/tick-list';
import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import type { CommunityRole } from '../managers';
import { ConcordSection } from './sectionElement';

@customElement('str-concord-person')
export class StrConcordPerson extends ConcordSection {
  @state() _asked?: 'remove' | 'ban';
  /** Of the open question */
  @state() _newKeys = false;
  /** Shown as it will be while it is given or taken */
  @state() _setting?: { id: string; has: boolean };

  get _who(): string {
    return this.context?.person ?? this.context?.message?.pubkey ?? '';
  }

  _ask(what: 'remove' | 'ban'): void {
    const at = this._at;
    this._error = '';
    // With a public link, whoever is banned comes back under another key: new keys help little there
    this._newKeys = !!at && !at.manager.hasPublicLink(at.id);
    this._asked = what;
  }

  async _setRole(id: string, has: boolean): Promise<void> {
    if (id !== 'admin' && id !== 'moderator') return;
    const { name } = this._m.roles[id];
    const who = this._who;
    this._setting = { id, has };
    await this._change((manager, at) => manager.setRole(at, who, id, has, name));
    this._setting = undefined;
  }

  /** The question stays open when it failed: it says why, and can be tried again */
  async _remove(): Promise<void> {
    const who = this._who;
    if (await this._change((manager, at) => manager.kick(at, who))) this._asked = undefined;
  }

  async _ban(): Promise<void> {
    const [who, newKeys] = [this._who, this._newKeys];
    if (await this._change((manager, at) => manager.ban(at, who, { newKeys })))
      this._asked = undefined;
  }

  _role = ({ id, ready, name, has, canChange }: CommunityRole): TickItem => {
    const m = this._m;
    return {
      id,
      label: ready ? m.roles[ready].name : (name ?? id),
      description: ready ? m.roles[ready].hint : m.otherRole,
      checked: this._setting?.id === id ? this._setting.has : has,
      disabled: this._busy || !canChange,
    };
  };

  _dialog() {
    const { _m: m, _asked: asked } = this;
    if (!asked) return nothing;
    const isBan = asked === 'ban';
    return html`<str-confirm-dialog
      open
      variant="danger"
      heading=${isBan ? m.ban : m.removePerson}
      message=${isBan ? m.banConfirm : m.removePersonConfirm}
      confirm-label=${isBan ? m.ban : m.removePerson}
      busy-label=${m.working}
      cancel-label=${m.cancel}
      ?busy=${this._busy}
      @str-confirm=${() => void (isBan ? this._ban() : this._remove())}
      @str-cancel=${() => {
        this._asked = undefined;
      }}
    >
      ${
        isBan
          ? html`<str-tick-list
              .items=${[
                {
                  id: 'keys',
                  label: m.newKeys,
                  description: m.newKeysHint,
                  checked: this._newKeys,
                  disabled: this._busy,
                },
              ]}
              @change=${(e: CustomEvent<{ checked: boolean }>) => {
                this._newKeys = e.detail.checked;
              }}
            ></str-tick-list>`
          : nothing
      }
      ${this._errorView()}
    </str-confirm-dialog>`;
  }

  override render() {
    const { _at: at, _m: m, _who: who, _busy: busy } = this;
    const person = at?.manager.person(at.id, who);
    const isAuthor = !this.context?.person;
    const button = (label: string, run: () => void) => html`<button
      type="button"
      class="str-button str-small str-danger"
      ?disabled=${busy}
      @click=${run}
    >
      ${label}
    </button>`;
    return html`${this._asked ? nothing : this._errorView()}
      ${
        !isAuthor && person?.roles.length
          ? html`<str-tick-list
              label=${m.rolesOf}
              .items=${person.roles.map(this._role)}
              @change=${(e: CustomEvent<{ id: string; checked: boolean }>) =>
                void this._setRole(e.detail.id, e.detail.checked)}
            ></str-tick-list>`
          : nothing
      }
      ${!isAuthor && person?.mayRemove ? button(m.removePerson, () => this._ask('remove')) : nothing}
      ${
        person?.mayBan && !person.isBanned
          ? button(isAuthor ? m.banAuthor : m.ban, () => this._ask('ban'))
          : nothing
      }
      ${
        person?.mayBan && person.isBanned
          ? html`<div>${m.isBanned}</div>
              <button
                type="button"
                class="str-button str-small"
                ?disabled=${busy}
                @click=${() => void this._change((manager, id) => manager.unban(id, who))}
              >
                ${m.unban}
              </button>`
          : nothing
      }
      ${this._dialog()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-concord-person': StrConcordPerson;
  }
}
