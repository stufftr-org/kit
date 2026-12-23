/**
 * <str-concord-manage>: changes a community's name and description, and adds channels: each only
 * for who may. The chat's Details show it; `.context` comes from there.
 */

import '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/prompt-dialog';
import { css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { ConcordSection } from './sectionElement';

@customElement('str-concord-manage')
export class StrConcordManage extends ConcordSection {
  static override styles = [
    ...ConcordSection.styles,
    css`
      form {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-3);
      }
    `,
  ];

  /** What the open dialog is for; the name and description are those from when it opened */
  @state() _open?: { title: string; about: string } | 'channel';

  _close(): void {
    this._open = undefined;
  }

  async _edit(e: SubmitEvent, before: { title: string; about: string }): Promise<void> {
    e.preventDefault();
    const data = new FormData(e.target as HTMLFormElement);
    const [title, about] = ['title', 'about'].map((name) => String(data.get(name) ?? '').trim());
    this._close();
    // Only what the user changed: someone else may have changed the rest meanwhile
    const change = {
      ...(title && title !== before.title ? { title } : {}),
      ...(about !== before.about ? { about } : {}),
    };
    if (Object.keys(change).length === 0) return;
    await this._change((manager, id) => manager.edit(id, change));
  }

  async _addChannel(name: string): Promise<void> {
    const title = name.trim();
    if (!title) return;
    this._close();
    await this._change((manager, id) => manager.addChannel(id, title));
  }

  _dialog() {
    const { _m: m, _open: open } = this;
    if (!open) return nothing;
    if (open === 'channel')
      return html`<str-prompt-dialog
        open
        required
        heading=${m.newChannel}
        label=${m.channelName}
        hint=${m.channelHint}
        confirm-label=${m.create}
        cancel-label=${m.cancel}
        @str-submit=${(e: CustomEvent<{ value: string }>) => void this._addChannel(e.detail.value)}
        @str-cancel=${() => this._close()}
      ></str-prompt-dialog>`;
    return html`<str-dialog open heading=${m.edit} @close=${() => this._close()}>
      <form @submit=${(e: SubmitEvent) => void this._edit(e, open)}>
        <label class="str-field">
          <span class="str-label">${m.title}</span>
          <input class="str-input" name="title" required .value=${open.title} />
        </label>
        <label class="str-field">
          <span class="str-label">${m.about}</span>
          <textarea class="str-input" name="about" rows="4" .value=${open.about}></textarea>
        </label>
        <div class="str-dialog-actions">
          <button type="button" class="str-button" @click=${() => this._close()}>${m.cancel}</button>
          <button type="submit" class="str-button str-filled">${m.save}</button>
        </div>
      </form>
    </str-dialog>`;
  }

  override render() {
    const { _at: at, _m: m } = this;
    const rights = at?.manager.rights(at.id);
    const button = (label: string, open: () => void) => html`<button
      type="button"
      class="str-button str-small"
      ?disabled=${this._busy}
      @click=${open}
    >
      ${label}
    </button>`;
    return html`${this._errorView()}
      ${
        at && rights?.edit
          ? button(m.edit, () => {
              this._open = at.manager.about(at.id);
            })
          : nothing
      }
      ${
        rights?.channels
          ? button(m.newChannel, () => {
              this._open = 'channel';
            })
          : nothing
      }
      ${this._dialog()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-concord-manage': StrConcordManage;
  }
}
