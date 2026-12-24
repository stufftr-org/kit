/**
 * @stufftr/web/render - Relays a page names, in `<str-render>` (#705): whether they're used, and
 * asking the reader about those not answered yet (`<str-relays-ask>`), also about those the link to
 * a page that wasn't found names
 */

import { namedRelaysOnDevice } from '@stufftr/local/browser';
import { naddrHints } from '@stufftr/manifest/naddrHints';
import type { ManifestRelaysContext } from '@stufftr/render/components';
import type { LoadedRender } from '@stufftr/render/load';
import type { HostState } from '@stufftr/render/runtime';
import type { Spec } from '@stufftr/render/specTypes';
import { html, nothing, type TemplateResult } from 'lit';
import type { LinkRelaysMessages } from './linkRelaysMessages';
import './relaysAskElement';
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

/** The relays the page would add, asked about above it */
export const relaysAskPart = (relays: readonly string[], m: RenderMessages): TemplateResult =>
  html`<str-relays-ask
    .named=${relays}
    label=${m.relaysAsk}
    remember=${m.relaysRemember}
  ></str-relays-ask>`;

/** What a link's page not found reads of its element */
interface LinkedPage {
  manifestRelays?: boolean;
  _m: LinkRelaysMessages;
}

/**
 * Below a page that wasn't found: the relays its links (`naddr1…`) name that the reader hasn't
 * answered; `answered` loads it again. Nothing when the element uses no named relays
 */
export const linkRelaysPart = (
  page: LinkedPage,
  links: ReadonlyArray<string | undefined>,
  answered: () => void
): TemplateResult | typeof nothing =>
  page.manifestRelays === false
    ? nothing
    : html`<str-relays-ask
            .named=${links.flatMap(naddrHints)}
        label=${page._m.linkRelaysAsk}
        remember=${page._m.relaysRemember}
        @str-relays-answered=${answered}
      ></str-relays-ask>`;

/** A link to a post type that wasn't found; none for one that is there but can't be drawn */
export const lostLink = (ref: unknown, loaded: LoadedRender | undefined): string | undefined =>
  typeof ref === 'string' && (!loaded || loaded.issues.some((i) => i.code === 'not-found'))
    ? ref
    : undefined;
