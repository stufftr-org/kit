/**
 * @stufftr/web/render - Relays a page names, in `<str-render>` (#705): whether they're used, and
 * the tick list asking the reader about those not answered yet (the device set to `ask`,
 * `@stufftr/local/browser`'s `manifestRelaysMode`)
 */

import { namedRelaysOnDevice, setRelayAnswers } from '@stufftr/local/browser';
import type { ManifestRelaysContext } from '@stufftr/render/components';
import type { HostState } from '@stufftr/render/runtime';
import type { Spec } from '@stufftr/render/specTypes';
import { html, nothing, type TemplateResult } from 'lit';
import '@stufftr/ui/web/tick-list';
import type { RenderMessages } from './renderMessages';
import { siteRelays } from './siteRelays';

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

/** What `namedRelays` reads of a `<str-render>` */
interface NamingRender extends HTMLElement {
  manifestRelays?: boolean;
  host?: HostState;
  spec?: Spec;
  /** Collects the relays to ask about while drawing */
  _asking: Set<string>;
}

/**
 * The relays the spec names: used or not, by the site (`siteRelays`: those it lists aren't asked
 * about) and the reader's device, and where those to ask about go
 */
export const namedRelays = (render: NamingRender): ManifestRelaysContext => ({
  on: manifestRelaysOn(render.manifestRelays, render.host, render.spec),
  onDevice: (named) => namedRelaysOnDevice(named, siteRelays(render)),
  asked: (relays) => {
    for (const relay of relays) render._asking.add(relay);
  },
});

/** What the tick list reads from and writes to: `<str-render>`'s */
export interface RelaysAsker {
  /** The relays the page names that the reader hasn't answered */
  _askedRelays: readonly string[];
  /** Those ticked so far (connect when remembered) */
  _relayTicks: ReadonlySet<string>;
  _m: RenderMessages;
}

/** The answers the Remember button saves: ticked relays connect, the others don't */
const rememberedRelays = (
  relays: readonly string[],
  ticked: ReadonlySet<string>
): Record<string, 'connect' | 'dont'> =>
  Object.fromEntries(relays.map((relay) => [relay, ticked.has(relay) ? 'connect' : 'dont']));

const ticking = (ticked: ReadonlySet<string>, relay: string, on: boolean): Set<string> => {
  const next = new Set(ticked);
  if (on) next.add(relay);
  else next.delete(relay);
  return next;
};

/**
 * The relays the page would add, as a tick list, and one button remembering all of them: ticked
 * ones to connect, the others not
 */
export function relaysAskPart(asker: RelaysAsker): TemplateResult | typeof nothing {
  const { _askedRelays: relays, _m: m } = asker;
  if (relays.length === 0) return nothing;
  return html`<div class="relays-ask" role="status">
    <str-tick-list
      exportparts="card, input"
      label=${m.relaysAsk}
      .items=${relays.map((relay) => ({ id: relay, label: relay, checked: asker._relayTicks.has(relay) }))}
      @change=${(e: CustomEvent<{ id: string; checked: boolean }>) => {
        asker._relayTicks = ticking(asker._relayTicks, e.detail.id, e.detail.checked);
      }}
    ></str-tick-list>
    <button
      class="str-button str-tonal"
      part="button"
      @click=${() => setRelayAnswers(rememberedRelays(relays, asker._relayTicks))}
    >
      ${m.relaysRemember}
    </button>
  </div>`;
}
