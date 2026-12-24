/** What Concord's sections share: the community they are about, one change at a time, its error */

import type { PanelContext } from '@stufftr/chat';
import { asError, fail, type Result } from '@stufftr/core/helpers/result';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import type { CommunityManager } from '../managers';
import { communityOf } from '../sections';
import { type ConcordMessages, concordMessages } from './concordMessages';

export class ConcordSection extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--str-space-2);
      }
    `,
  ];

  /** Set by the panel, again whenever the chat changes */
  @property({ attribute: false }) context?: PanelContext;

  @state() _busy = false;
  @state() _error = '';

  get _m(): ConcordMessages {
    return concordMessages();
  }

  get _at(): { id: string; manager: CommunityManager } | undefined {
    return this.context && communityOf(this.context);
  }

  /** Whether it worked. The manager checks the user's rights again */
  async _change(
    run: (manager: CommunityManager, community: string) => Promise<Result<unknown>>
  ): Promise<boolean> {
    if (this._busy) return false;
    this._busy = true;
    this._error = '';
    const at = this._at;
    // A run may also throw: code it loads can't be fetched, say
    const result = await (async () =>
      at ? run(at.manager, at.id) : fail(this._m.notHere))().catch((error: unknown) =>
      fail(asError(error))
    );
    this._busy = false;
    if (!result.success) this._error = this._m.failed(result.error.message);
    return result.success;
  }

  _errorView() {
    return this._error
      ? html`<div class="str-message str-error" role="alert">${this._error}</div>`
      : nothing;
  }
}
