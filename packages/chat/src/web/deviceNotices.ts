/** In the chat list: adding a device to chats that are on each device (Marmot) */

import { html, nothing, type TemplateResult } from 'lit';
import type { ChatMessages } from '../chatMessages';
import type { DeviceLinks, DeviceState, Result } from '../types';

export interface DeviceNoticesContext {
  state: DeviceState;
  devices: DeviceLinks;
  messages: ChatMessages;
  /** Why the last answer failed */
  error: string;
  /** Runs what may ask the signer, and shows its error */
  run: (action: () => Promise<Result<unknown>>) => void;
}

const button = (label: string, action: () => void, style = 'str-text') =>
  html`<button type="button" class="str-button ${style} str-small" part="button" @click=${action}>
    ${label}
  </button>`;

const notice = (text: string, code: string, buttons: TemplateResult) =>
  html`<div class="device str-message str-info" role="status">
    <p>${text}</p>
    ${code ? html`<code>${code}</code>` : nothing}
    <div class="str-toolbar">${buttons}</div>
  </div>`;

export const deviceNotices = ({ state, devices, messages: m, error, run }: DeviceNoticesContext) =>
  html`${state.requests.map(({ code }) =>
    notice(
      m.deviceAsks,
      code,
      html`${button(m.deviceAdd, () => run(() => devices.answer(code, true)), 'str-filled')}
      ${button(m.deviceRefuse, () => run(() => devices.answer(code, false)))}`
    )
  )}
  ${
    state.code
      ? notice(
          m.deviceCompare,
          state.code,
          button(m.cancel, () => void devices.dismiss())
        )
      : state.isNew
        ? notice(
            m.deviceNew,
            '',
            html`${button(m.deviceAsk, () => run(devices.ask), 'str-tonal')}
            ${button(m.notNow, () => void devices.dismiss())}`
          )
        : nothing
  }
  ${error ? html`<div class="str-message str-error" role="alert">${error}</div>` : nothing}`;
