/** <str-chat>'s `community`: its element loads with the first one, as it holds a chat panel */

import { strExportParts } from '@stufftr/ui';
import { html } from 'lit';
import type { NostrChat } from './chatElement';

export const communityView = (element: NostrChat) => {
  // Drawn once it is there: made before, it would connect without the chat it is given
  if (!customElements.get('str-chat-community')) {
    void import('./communityElement').then(() => element.requestUpdate());
    return html`<slot name="back"></slot>
      <div class="str-loading">${element._m.loading}</div>`;
  }
  return html`<slot name="back"></slot
    ><str-chat-community
      exportparts=${strExportParts}
      .chat=${element.chat}
      .messages=${element.messages}
      .theme=${element.theme}
      .community=${element.community ?? ''}
      .channel=${element.channel}
      .heading=${element.heading}
      .mode=${element.mode}
      .inviteRelays=${element.inviteRelays}
    ></str-chat-community>`;
};
