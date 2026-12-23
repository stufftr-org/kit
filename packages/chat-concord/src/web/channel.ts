/** <str-concord-channel>: changes a channel's name and topic. The chat's Details show it */

import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { channelOf } from '../sections';
import { type Named, nameForm, nameFormStyles } from './nameForm';
import { ConcordSection } from './sectionElement';

@customElement('str-concord-channel')
export class StrConcordChannel extends ConcordSection {
  static override styles = [...ConcordSection.styles, nameFormStyles];

  /** As it was when the dialog opened */
  @state() _open?: Named;

  async _save(change: Partial<Named>): Promise<void> {
    const { context } = this;
    this._open = undefined;
    if (!context || Object.keys(change).length === 0) return;
    await this._change((manager, id) => manager.editChannel(id, channelOf(context), change));
  }

  override render() {
    const { _m: m, _open: open } = this;
    return html`${this._errorView()}
      <button
        type="button"
        class="str-button str-small"
        ?disabled=${this._busy}
        @click=${() => {
          const { title = '', about = '' } = this.context?.conversation ?? {};
          this._open = { title, about };
        }}
      >
        ${m.editChannel}
      </button>
      ${
        open
          ? nameForm(
              { heading: m.editChannel, aboutLabel: m.topic, before: open, messages: m },
              {
                save: (change) => void this._save(change),
                close: () => {
                  this._open = undefined;
                },
              }
            )
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-concord-channel': StrConcordChannel;
  }
}
