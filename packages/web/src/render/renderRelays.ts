/**
 * @stufftr/web/render - Relays a page names, in `<str-render>` (#705): whether they're used, and
 * the line asking the reader about those not answered yet (the device set to `ask`,
 * `@stufftr/local/browser`'s `manifestRelaysMode`)
 */

import type { HostState } from '@stufftr/render/runtime';
import type { Spec } from '@stufftr/render/specTypes';
import { html, nothing, type TemplateResult } from 'lit';
import type { RenderMessages } from './renderMessages';

/**
 * Whether the relays a page names are used: the element's `manifestRelays`, else the host's
 * (`/host/manifestRelays`), else its root element's own; default true
 */
export function manifestRelaysOn(
  own: boolean | undefined,
  host: HostState | undefined,
  spec: Spec | undefined
): boolean {
  if (typeof own === 'boolean') return own;
  const fromHost = (host as { manifestRelays?: unknown } | undefined)?.manifestRelays;
  if (typeof fromHost === 'boolean') return fromHost;
  const root = spec?.elements[spec.root]?.props as Record<string, unknown> | undefined;
  return root?.manifestRelays !== false;
}

/** Each relay the page would add, with Connect / Don't; `answer` gets the relay and the reply */
export const relaysAskPart = (
  relays: readonly string[],
  m: RenderMessages,
  answer: (relay: string, connect: boolean) => void
): TemplateResult | typeof nothing =>
  relays.length > 0
    ? html`<div class="relays-ask" role="status">
        <p class="str-message str-hint" part="hint">${m.relaysAsk}</p>
        ${relays.map(
          (relay) => html`<p class="relay-ask" part="card">
            <span class="relay" part="label">${relay}</span>
            <span class="relay-answers">
            <button class="str-button str-tonal" part="button" @click=${() => answer(relay, true)}>
              ${m.relayConnect}
            </button>
            <button class="str-button str-text" part="button" @click=${() => answer(relay, false)}>
              ${m.relayDont}
            </button>
            </span>
          </p>`
        )}
      </div>`
    : nothing;
