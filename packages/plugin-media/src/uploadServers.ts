/**
 * Where an upload goes, and what servers answer: Blossom servers (the user's own list first,
 * then the field's), then a NIP-96 endpoint (nostr.build by default) as the last resort.
 * The Blossom upload itself is `@stufftr/signer`'s, shared with other packages.
 */

import { siteOf } from '@stufftr/core/helpers/url';
import { type EventTemplate, normalizeServer } from '@stufftr/core/nostr/blossom';
import type { MediaFileInfo } from '@stufftr/core/nostr/imeta';
import { isPublicHttpsUrl } from '@stufftr/core/nostr/relays';
import {
  parseAnswer,
  statusFailure,
  type UploadAnswer,
  type UploadFailure,
  type UploadFailureKind,
  uploadFailure,
} from '@stufftr/signer';
import type { MediaPluginConfig } from './core';

export {
  blossomResult,
  blossomUploadUrl,
  type UploadAnswer,
  type UploadFailure,
  uploadFailure,
  uploadFailureKind,
} from '@stufftr/signer';

/** nostr.build's NIP-98 upload: free Nostr media hosting, the URL chosen by the server */
export const NOSTR_BUILD_UPLOAD = 'https://nostr.build/api/v2/upload/files';

/**
 * Servers that take any file, also encrypted ones (many take only photos and videos): for users
 * without media servers of their own (kind 10063), and when theirs refuse the file
 */
export const ANY_FILE_SERVERS: readonly string[] = [
  'https://blossom.primal.net',
  'https://blossom.ditto.pub',
  'https://nostr.download',
];

/** A Blossom server (`PUT /upload`, the file's URL is its hash) or a NIP-96 / nostr.build endpoint */
export type UploadTarget = { type: 'blossom'; server: string } | { type: 'nip96'; url: string };

/**
 * The servers to try, in order: the user's Blossom servers (their kind 10063 list, unless the
 * field sets `userServers: false`), the field's `blossomServers`, then `uploadUrl` (default
 * nostr.build). Public `https://` ones only: the file and the signed authorization go there (#779)
 */
export const uploadTargets = (
  config: MediaPluginConfig,
  userServers: readonly string[] = []
): UploadTarget[] => {
  const blossom = [
    ...new Set(
      [...(config.userServers === false ? [] : userServers), ...(config.blossomServers ?? [])]
        .map(normalizeServer)
        .filter((server) => isPublicHttpsUrl(server))
    ),
  ];
  const { uploadUrl = '' } = config;
  return [
    ...blossom.map((server): UploadTarget => ({ type: 'blossom', server })),
    { type: 'nip96', url: isPublicHttpsUrl(uploadUrl) ? uploadUrl : NOSTR_BUILD_UPLOAD },
  ];
};

/** The host a target uploads to, e.g. to tell the user where their files go */
export const targetHost = (target: UploadTarget): string =>
  siteOf(target.type === 'blossom' ? target.server : target.url);

/**
 * A NIP-98 authorization of one request (kind 27235), for a signer to sign. `payload`: the SHA-256
 * (hex) of the file it is for, as an upload's body is a form around it (NIP-96)
 */
export const nip98AuthEvent = (
  url: string,
  method: string,
  now = Math.floor(Date.now() / 1000),
  payload?: string
): EventTemplate => ({
  kind: 27235,
  created_at: now,
  tags: [['u', url], ['method', method], ...(payload ? [['payload', payload]] : [])],
  content: '',
});

type Nip96Response = {
  url?: string;
  data?: Nip96Item | Nip96Item[];
  nip94_event?: { tags?: string[][] };
};
type Nip96Item = {
  url?: string;
  sha256?: string;
  mime?: string;
  size?: number;
  blurhash?: string;
  dimensions?: { width?: number; height?: number };
};

const isFileUrl = (url: unknown): url is string => typeof url === 'string' && isPublicHttpsUrl(url);

/** What a NIP-96 / nostr.build answer says about the file: its URL (public `https://`), and type, hash, size if given */
export const readNip96Response = (json: unknown): MediaFileInfo | undefined => {
  const resp = json as Nip96Response | undefined;
  const item = Array.isArray(resp?.data) ? resp?.data[0] : resp?.data;
  const nip94 = new Map(
    (resp?.nip94_event?.tags ?? []).map((t) => [t[0] ?? '', t[1] ?? ''] as [string, string])
  );
  const url = item?.url ?? resp?.url ?? nip94.get('url');
  if (!isFileUrl(url)) return undefined;
  const width = item?.dimensions?.width;
  const height = item?.dimensions?.height;
  const info: MediaFileInfo = { url };
  const type = item?.mime ?? nip94.get('m');
  const sha256 = item?.sha256 ?? nip94.get('x');
  const dim = width && height ? `${width}x${height}` : nip94.get('dim');
  if (type) info.type = type;
  if (sha256) info.sha256 = sha256.toLowerCase();
  if (typeof item?.size === 'number') info.size = item.size;
  if (dim) info.dim = dim;
  if (item?.blurhash ?? nip94.get('blurhash'))
    info.blurhash = item?.blurhash ?? nip94.get('blurhash');
  return info;
};

/** The file a NIP-96 / nostr.build request stored, or why there's none */
export const nip96Result = (
  answer: UploadAnswer,
  signedIn: boolean
): MediaFileInfo | UploadFailure =>
  statusFailure(answer, signedIn) ??
  readNip96Response(parseAnswer(answer.body)) ??
  uploadFailure('rejected', 'No URL in upload response');

/** Whether the next server may succeed where this one failed: not when the user cancelled */
export const tryNextServer = (kind: UploadFailureKind | undefined): boolean => kind !== 'cancelled';
