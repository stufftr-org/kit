/** Deploying a site from the browser (or anywhere with fetch), and reusing one already there */

import { fail, type Result } from '@stufftr/core/helpers/result';
import { isPublicHttpsUrl } from '@stufftr/core/nostr/relays';
import {
  fetchBlossomServers,
  fetchEvents,
  getPublicKey,
  isDryRun,
  knownPublicKey,
  publishToRelays,
  type SignTemplate,
  serverHasBlob,
  sha256Hex,
  signEvent,
  uploadBlobs,
} from '@stufftr/signer';
import {
  aggregateHash,
  isSiteName,
  NAMED_SITE_KIND,
  SITE_SNAPSHOT_KIND,
  type SitePath,
  sitePaths,
  siteTemplate,
  siteUrl,
  snapshotTemplate,
  snapshotUrl,
} from './site';

export const DEFAULT_SITE_RELAYS = ['wss://relay.nsite.lol', 'wss://relay.primal.net'];
export const DEFAULT_SITE_SERVERS = ['https://blossom.primal.net', 'https://blossom.band'];

/** A file to deploy; `path` is absolute, e.g. `/index.html` */
export interface SiteFile {
  path: string;
  content: string | Uint8Array;
  type: string;
}

export type DeployStep = 'looking' | 'uploading' | 'publishing';

export interface DeployOptions {
  /** The site's name (see `isSiteName`); deploying under it again replaces it */
  name: string;
  title?: string;
  description?: string;
  /** Signer; default the browser's (NIP-07) */
  signer?: { pubkey: string; sign: SignTemplate };
  /** Blossom servers; default the user's own and DEFAULT_SITE_SERVERS */
  servers?: string[];
  relays?: string[];
  gateway?: string;
  /** Look for the same files deployed by anyone, and leave a snapshot others can reuse */
  reuse?: boolean;
  /** Replace the user's site of this name when it has other files; else SITE_EXISTS */
  replace?: boolean;
  onStep?: (step: DeployStep) => void;
}

/** The error's message when the user has another site of that name (`replace`) */
export const SITE_EXISTS = 'site-exists';

export interface Deployment {
  url: string;
  /** Someone had deployed these files already: nothing was signed or uploaded */
  reused: boolean;
  /** Test mode: nothing was uploaded or sent, so the URL doesn't work */
  dryRun?: boolean;
}

const bytes = (content: SiteFile['content']) =>
  typeof content === 'string' ? new TextEncoder().encode(content) : content;

/** Whether every file is still on one of the servers */
const available = async (paths: readonly SitePath[], servers: readonly string[]) => {
  for (const { sha256 } of paths) {
    const found = await Promise.all(servers.map((server) => serverHasBlob(server, sha256)));
    if (!found.includes(true)) return false;
  }
  return servers.length > 0;
};

/** A server URL as compared: lower case, without a trailing slash */
const sameServer = (url: string): string => url.trim().toLowerCase().replace(/\/+$/, '');

/**
 * The servers of a snapshot that are asked: those it names that are known (`servers`) and public
 * `https://`. Anyone can publish a snapshot naming any server: one on this device or network
 * would be probed, and one its author runs could answer for files the gateway can't find
 * (review 6471350205)
 */
const askedServers = (event: { tags: string[][] }, known: readonly string[]): string[] => {
  const named = new Set(
    event.tags.flatMap(([t, url]) => (t === 'server' && url ? [sameServer(url)] : []))
  );
  // The known server's own URL, not the event's spelling of it
  return known.filter((url) => isPublicHttpsUrl(url) && named.has(sameServer(url)));
};

/**
 * The URL of a snapshot with exactly these files, deployed by anyone. Only snapshots: a named
 * site's owner could replace it later. The hash is computed again, not taken from the event;
 * only known servers (`servers`, default DEFAULT_SITE_SERVERS) are asked for the files.
 */
export async function findDeployment(
  x: string,
  options: Pick<DeployOptions, 'relays' | 'gateway' | 'servers'> = {}
): Promise<string | undefined> {
  const relays = options.relays ?? DEFAULT_SITE_RELAYS;
  const known = options.servers ?? DEFAULT_SITE_SERVERS;
  const events = await fetchEvents({ kinds: [SITE_SNAPSHOT_KIND], '#x': [x], limit: 10 }, relays);
  for (const event of events) {
    const paths = sitePaths(event);
    if ((await aggregateHash(paths)) !== x) continue;
    if (await available(paths, askedServers(event, known)))
      return snapshotUrl(event.id, options.gateway);
  }
  return undefined;
}

const browserSigner = async (): Promise<{ pubkey: string; sign: SignTemplate }> => {
  const pubkey = await getPublicKey();
  return { pubkey, sign: (template) => signEvent({ ...template, pubkey }) };
};

/** Whether the user has a site of this name with other files */
const hasOther = async (pubkey: string, name: string, x: string, relays: string[]) => {
  const filter = { kinds: [NAMED_SITE_KIND], authors: [pubkey], '#d': [name] };
  for (const site of await fetchEvents(filter, relays, { waitForAll: true })) {
    if ((await aggregateHash(sitePaths(site))) !== x) return true;
  }
  return false;
};

interface Prepared {
  blobs: { data: Uint8Array; type: string }[];
  paths: SitePath[];
  x: string;
  relays: string[];
}

/** Uploads, then publishes the site (and with `reuse` its snapshot) */
const put = async (site: Prepared, options: DeployOptions): Promise<Result<Deployment>> => {
  const { name, onStep } = options;
  const { paths, x, relays } = site;
  const { pubkey, sign } = options.signer ?? (await browserSigner());
  const url = siteUrl(pubkey, name, options.gateway);
  if (isDryRun()) return { success: true, data: { url, reused: false, dryRun: true } };
  if (!options.replace && (await hasOther(pubkey, name, x, relays))) {
    return fail(SITE_EXISTS);
  }

  onStep?.('uploading');
  const servers = options.servers ?? [
    ...new Set([...(await fetchBlossomServers(pubkey)), ...DEFAULT_SITE_SERVERS]),
  ];
  const uploaded = await uploadBlobs(site.blobs, servers, sign);
  if (!uploaded.success) return uploaded;

  onStep?.('publishing');
  const used = servers.filter((s) => uploaded.data.some((blob) => blob.servers.includes(s)));
  const info = { title: options.title, description: options.description, servers: used };
  const sent = await publishToRelays(await sign(siteTemplate(name, paths, x, info)), relays);
  if (sent.success === 0) return fail('No relay accepted the site');
  if (options.reuse) {
    // Refused or failed: the site is deployed all the same, others just can't reuse it
    await sign(snapshotTemplate(pubkey, name, paths, x, info))
      .then((event) => publishToRelays(event, relays))
      .catch(() => undefined);
  }
  return { success: true, data: { url, reused: false } };
};

/** Uploads the files, signs the site's event and publishes it; returns where it is */
export async function deploySite(
  files: readonly SiteFile[],
  options: DeployOptions
): Promise<Result<Deployment>> {
  const { name, gateway } = options;
  const relays = options.relays ?? DEFAULT_SITE_RELAYS;
  if (!isSiteName(name)) return fail(`Not a site name: "${name}"`);
  try {
    const blobs = files.map((file) => ({ data: bytes(file.content), type: file.type }));
    const hashes = await Promise.all(blobs.map((blob) => sha256Hex(blob.data)));
    const paths = files.map(({ path }, i) => ({ path, sha256: hashes[i] as string }));
    const x = await aggregateHash(paths);
    // Test mode asks no servers (review 6472229869)
    if (options.reuse && !isDryRun()) {
      options.onStep?.('looking');
      // Asked on the servers it would upload to: the user's own and the defaults. The key as
      // known, without asking the signer: a reused site needs no signature
      const pubkey = options.signer?.pubkey ?? knownPublicKey();
      const own =
        options.servers ?? (pubkey ? await fetchBlossomServers(pubkey).catch(() => []) : []);
      const servers = [...new Set([...own, ...(options.servers ? [] : DEFAULT_SITE_SERVERS)])];
      const url = await findDeployment(x, { relays, gateway, servers }).catch(() => undefined);
      if (url) return { success: true, data: { url, reused: true } };
    }
    return await put({ blobs, paths, x, relays }, options);
  } catch (error) {
    return fail(error);
  }
}
