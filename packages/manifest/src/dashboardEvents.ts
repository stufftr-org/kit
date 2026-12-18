/**
 * @stufftr/manifest/dashboardEvents - Dashboards on Nostr (#458): kind 30078 like manifests, told
 * apart by the type label `dashboard` (#653) and by having a `root`; read by address, with the
 * dashboards one `extends`
 */

import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { decodeNaddr } from '@stufftr/core/nostr/nip19';
import { fetchEvents } from '@stufftr/signer';
import {
  type Dashboard,
  type DashboardOptions,
  type LoadedDashboard,
  loadDashboardJson,
  mergeDashboards,
} from './dashboard';
import {
  buildManifestDTag,
  NAMESPACE,
  NIP78_KIND,
  parseManifestATag,
  TYPE_LABEL_NAMESPACE,
  typeLabelTags,
} from './nip78';
import { MANIFEST_FORMAT } from './types';

/** A relay filter's part listing dashboards by their type label */
export const DASHBOARD_TYPE_FILTER = {
  kinds: [NIP78_KIND],
  '#L': [TYPE_LABEL_NAMESPACE],
  '#l': ['dashboard'],
};

const shortened = (text: string): string =>
  text.length > 280 ? `${text.slice(0, 279).trimEnd()}…` : text;

/**
 * A dashboard as an unsigned event. Its `d` tag is `stufftr:<id>`, like a manifest's: one author's
 * dashboard and manifest need different ids.
 */
export function dashboardToEvent(dashboard: Dashboard, pubkey = ''): UnsignedNostrEvent {
  const { name = dashboard.id, description, tags = [] } = dashboard.metadata ?? {};
  return {
    kind: NIP78_KIND,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ['d', buildManifestDTag(dashboard.id)],
      ...(dashboard.metadata?.name ? [['name', name] as [string, string]] : []),
      ...tags.map((tag): [string, string] => ['t', tag]),
      ['t', NAMESPACE],
      ...typeLabelTags('dashboard'),
      [
        'alt',
        shortened(`Page (stufftr dashboard): ${name}${description ? `. ${description}` : ''}`),
      ],
    ],
    content: JSON.stringify({ ...dashboard, format: MANIFEST_FORMAT }),
    pubkey,
  };
}

/** A dashboard from its event; undefined for other events, also a manifest's */
export function eventToDashboard(
  event: { kind: number; content: string; tags: string[][] },
  options?: DashboardOptions
): LoadedDashboard | undefined {
  const dTag = event.tags.find((t) => t[0] === 'd')?.[1];
  if (event.kind !== NIP78_KIND || !dTag || !parseManifestATag(`${NIP78_KIND}::${dTag}`)) {
    return undefined;
  }
  const loaded = loadDashboardJson(event.content, options);
  return loaded.dashboard ? loaded : undefined;
}

export interface FetchDashboardOptions extends DashboardOptions {
  relays?: string[];
}

const MAX_EXTENDS = 10;

async function fetchOne(
  address: string,
  options: FetchDashboardOptions
): Promise<LoadedDashboard | undefined> {
  const ref = parseManifestATag(address);
  if (!ref?.pubkey) return undefined;
  const filter = { kinds: [NIP78_KIND], authors: [ref.pubkey], '#d': [ref.dTag] };
  const events = await fetchEvents(filter, options.relays).catch(() => []);
  for (const event of [...events].sort((a, b) => b.created_at - a.created_at)) {
    const loaded = eventToDashboard(event, options);
    if (loaded) return loaded;
  }
  return undefined;
}

async function resolve(
  dashboard: Dashboard,
  options: FetchDashboardOptions,
  seen: readonly string[]
): Promise<LoadedDashboard> {
  const refs = [dashboard.extends ?? []].flat().filter((ref) => !seen.includes(ref));
  const missing: string[] = [];
  const parents = await Promise.all(
    (seen.length < MAX_EXTENDS ? refs : []).map(async (ref) => {
      const found = (await fetchOne(ref, options))?.dashboard;
      const parent = found && (await resolve(found, options, [...seen, ref])).dashboard;
      if (!parent) missing.push(ref);
      return parent ?? [];
    })
  );
  const merged = mergeDashboards(dashboard, parents.flat(), options);
  const notFound = missing.map((ref) => ({
    severity: 'presentation' as const,
    code: 'extends-missing',
    path: '/extends',
    detail: ref,
  }));
  return { ...merged, issues: [...merged.issues, ...notFound] };
}

/** A loaded dashboard with those it `extends` read from relays and merged in */
export const resolveDashboard = (
  loaded: LoadedDashboard,
  options: FetchDashboardOptions = {}
): Promise<LoadedDashboard> =>
  loaded.dashboard?.extends ? resolve(loaded.dashboard, options, []) : Promise.resolve(loaded);

/** The newest version of a published dashboard by address (`30078:…` or `naddr1…`) */
export async function fetchDashboard(
  reference: string,
  options: FetchDashboardOptions = {}
): Promise<LoadedDashboard | undefined> {
  const bare = reference.trim().replace(/^nostr:/, '');
  const address = bare.startsWith('naddr1') ? decodeNaddr(bare) : bare;
  const loaded = address ? await fetchOne(address, options) : undefined;
  return loaded && resolveDashboard(loaded, options);
}
