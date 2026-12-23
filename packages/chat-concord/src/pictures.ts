/**
 * Communities' pictures: encrypted files on media servers. The device keeps a small one of each,
 * encrypted like the memberships, so they show without a download.
 */

import type { ConcordClientOptions, ConcordCommunity } from '@applesauce/concord/client';
import type { Result } from '@stufftr/core/helpers/result';
import { blobUrl } from '@stufftr/core/nostr/blossom';
import type { SignTemplate, UploadedBlob } from '@stufftr/signer';
import type { ConcordStorage } from './storage';
import type { Stream } from './streams';

/** What needs a browser (`browserPictures`) */
export interface PictureTools {
  /** A small one, as a `data:` address */
  thumbnail: (picture: Blob) => Promise<string>;
  /** To these servers, or to common ones when there are none */
  upload: (
    data: Uint8Array,
    servers: readonly string[],
    sign: SignTemplate
  ) => Promise<Result<UploadedBlob[]>>;
}

const KEY = 'stufftr:pictures';
const MAX_BYTES = 10 * 1024 * 1024;

/** Reads encrypted bytes, and stops when there are more than allowed */
const download: NonNullable<ConcordClientOptions['mediaTransport']> = async (
  url,
  { signal, maxBytes }
) => {
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok || !response.body)
    throw new Error(`The media server answered ${response.status}`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error('This file is too large');
    }
    chunks.push(part.value);
  }
  return new Uint8Array(await new Blob(chunks as BlobPart[]).arrayBuffer());
};

/** For the client: how it reads and writes pictures */
export const pictureOptions = (
  tools: PictureTools | undefined,
  sign: SignTemplate
): Pick<ConcordClientOptions, 'mediaTransport' | 'uploader'> =>
  tools
    ? {
        mediaTransport: download,
        uploader: {
          upload: async (blob, { targets }) => {
            const type = 'application/octet-stream';
            const data = new Uint8Array(await blob.arrayBuffer());
            const uploaded = await tools.upload(data, targets.servers, sign);
            if (!uploaded.success) throw uploaded.error;
            const [stored] = uploaded.data;
            const server = stored?.servers[0];
            if (!stored || !server) throw new Error('No media server took the picture');
            return { url: blobUrl(server, stored.sha256, type) };
          },
        },
      }
    : {};

export interface KnownPictures {
  of: (community: string) => string | undefined;
  /** Reads the community's picture, again when it is another one; returns what stops it */
  follow: (community: ConcordCommunity, onChange: () => void) => () => void;
  /** The user left it */
  forget: (community: string) => void;
}

export async function knownPictures(
  storage: ConcordStorage,
  tools: PictureTools | undefined
): Promise<KnownPictures> {
  const kept = await storage.getItem(KEY);
  /** By community; `of`: the hash of the picture it was made from */
  const known = new Map<string, { of: string; url: string }>(JSON.parse(kept ?? '[]'));
  let writing: Promise<unknown> = Promise.resolve();
  const save = (): void => {
    const value = JSON.stringify([...known]);
    writing = writing.then(() => storage.setItem(KEY, value)).catch(() => undefined);
  };

  const read = async (community: ConcordCommunity, hash: string): Promise<boolean> => {
    const result = await community.media.readImage('icon', { maxBytes: MAX_BYTES });
    // A server that doesn't answer: the one before stays, and the next start tries again
    if (result.status !== 'ready' || !tools) return false;
    const url = await tools.thumbnail(result.blob);
    // Another one took its place meanwhile
    if (community.state$.value.metadata?.icon?.hash !== hash) return false;
    known.set(community.communityId, { of: hash, url });
    return true;
  };

  return {
    of: (community) => known.get(community)?.url,
    forget: (community) => {
      if (known.delete(community)) save();
    },
    follow: (community, onChange) => {
      const id = community.communityId;
      let wanted: string | undefined;
      let stopped = false;
      let isCurrent = false;
      const check = (): void => {
        const { metadata } = community.state$.value;
        const hash = metadata?.icon?.hash ?? '';
        // After a start the picture isn't known yet: only what the relays confirmed has none
        if (hash === wanted || (!hash && !isCurrent)) return;
        wanted = hash;
        if (hash === (known.get(id)?.of ?? '')) return;
        const changed = hash ? read(community, hash) : Promise.resolve(known.delete(id));
        changed.then(
          (isNew) => {
            if (!isNew) return;
            save();
            if (!stopped) onChange();
          },
          () => {}
        );
      };
      const states: Stream<unknown> = community.state$;
      const following = states.subscribe(check);
      const current$: Stream<boolean> = community.authoritative$;
      const confirming = current$.subscribe((is) => {
        isCurrent = is;
        check();
      });
      return () => {
        stopped = true;
        following.unsubscribe();
        confirming.unsubscribe();
      };
    },
  };
}
