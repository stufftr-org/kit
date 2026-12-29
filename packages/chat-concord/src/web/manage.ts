/**
 * <str-concord-manage>: changes a community's name, description and picture, and adds channels: each only
 * for who may. The chat's Details show it; `.context` comes from there.
 */

import '@stufftr/ui/web/drop-zone';
import '@stufftr/ui/web/prompt-dialog';
import '@stufftr/ui/web/tick-list';
import { css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { type Named, nameForm, nameFormStyles } from './nameForm';
import { ConcordSection } from './sectionElement';

@customElement('str-concord-manage')
export class StrConcordManage extends ConcordSection {
  static override styles = [
    ...ConcordSection.styles,
    nameFormStyles,
    css`
      .picture {
        display: flex;
        align-items: center;
        gap: var(--str-space-3);
      }
      .picture str-drop-zone {
        flex: 1;
      }
    `,
  ];

  /** What the open dialog is for; the name and description are those from when it opened */
  @state() _open?: Named | 'channel';
  /** The new channel */
  @state() _isPrivate = false;
  /** What saving does with the picture; `url` shows the chosen one */
  @state() _picture?: { file: File; url: string } | 'none';

  _close(): void {
    this._open = undefined;
    this._choose(undefined);
  }

  _choose(picture: File | 'none' | undefined): void {
    if (typeof this._picture === 'object') URL.revokeObjectURL(this._picture.url);
    this._picture =
      typeof picture === 'object' ? { file: picture, url: URL.createObjectURL(picture) } : picture;
  }

  async _edit(change: Partial<Named>): Promise<void> {
    const picture = this._picture;
    this._close();
    if (Object.keys(change).length > 0)
      if (!(await this._change((manager, id) => manager.edit(id, change)))) return;
    if (picture)
      await this._change(async (manager, id) => {
        if (picture === 'none') return manager.setPicture(id, undefined);
        // Without where it was taken
        const { withoutMetadata } = await import('@stufftr/plugin-media/browser');
        return manager.setPicture(id, await withoutMetadata(picture.file));
      });
  }

  async _addChannel(name: string): Promise<void> {
    const title = name.trim();
    if (!title) return;
    const isPrivate = this._isPrivate;
    this._close();
    await this._change((manager, id) => manager.addChannel(id, title, { isPrivate }));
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
        hint=${this._isPrivate ? '' : m.channelHint}
        confirm-label=${m.create}
        cancel-label=${m.cancel}
        @str-submit=${(e: CustomEvent<{ value: string }>) => void this._addChannel(e.detail.value)}
        @str-cancel=${() => this._close()}
        >${
          this._at?.manager.hasNewRoles(this._at.id)
            ? html`<str-tick-list
                .items=${[
                  {
                    id: 'private',
                    label: m.privateChannel,
                    description: m.privateChannelHint,
                    checked: this._isPrivate,
                  },
                ]}
                @change=${(e: CustomEvent<{ checked: boolean }>) => {
                  e.stopPropagation();
                  this._isPrivate = e.detail.checked;
                }}
              ></str-tick-list>`
            : nothing
        }</str-prompt-dialog
      >`;
    return nameForm(
      {
        heading: m.edit,
        aboutLabel: m.about,
        before: open,
        messages: m,
        extra: this._pictureField(),
      },
      { save: (change) => void this._edit(change), close: () => this._close() }
    );
  }

  _pictureField() {
    const { _m: m, _picture: chosen } = this;
    const url =
      chosen === 'none'
        ? undefined
        : (chosen?.url ?? this.context?.conversation.community?.picture);
    return html`<div class="str-field">
      <span class="str-label">${m.picture}</span>
      <div class="picture">
        ${url ? html`<img class="str-avatar" src=${url} alt="" />` : nothing}
        <str-drop-zone
          accept="image/png,image/jpeg,image/webp,image/gif"
          label=${m.choosePicture}
          hint=${m.pictureHint}
          @files=${(e: CustomEvent<File[]>) => this._choose(e.detail[0])}
        ></str-drop-zone>
      </div>
      ${
        url
          ? html`<div>
              <button
                type="button"
                class="str-button str-small str-text"
                @click=${() => this._choose('none')}
              >
                ${m.removePicture}
              </button>
            </div>`
          : nothing
      }
    </div>`;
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
              this._isPrivate = false;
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
