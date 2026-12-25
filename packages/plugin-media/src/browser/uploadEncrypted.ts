/** Uploading a file encrypted, for a private space's post: its URL carries the key (#790) */

import { blobUrl, extensionOf } from '@stufftr/core/nostr/blossom';
import { encryptedFileUrl, encryptFile } from '@stufftr/core/nostr/encryptedFile';
import type { OutboxUpload } from '@stufftr/local';
import { type SignTemplate, uploadBlobs } from '@stufftr/signer';
import type { MediaPluginConfig } from '../core';
import { mediaFileOf, rememberMediaFile } from '../mediaFiles';
import { ANY_FILE_SERVERS, uploadFailure, uploadTargets } from '../uploadServers';
import { mediaDim, userServers } from './uploadMedia';
import { signWithBrowser } from './uploadRequest';

const sign: SignTemplate = async (template) => {
  const signed = await signWithBrowser(template);
  if (!signed) throw uploadFailure('sign-in', 'Sign in to upload');
  return signed as Awaited<ReturnType<SignTemplate>>;
};

const extensionFor = ({ type, name = '' }: OutboxUpload): string =>
  extensionOf(type) ?? /\.([a-z0-9]{1,8})$/i.exec(name)?.[1]?.toLowerCase() ?? 'bin';

/**
 * Encrypts the prepared file with a key of its own and uploads that to the user's Blossom servers
 * (else the field's, else ones that take any file); its URL with the key
 */
export async function uploadEncrypted(upload: OutboxUpload, file: Blob): Promise<string> {
  const config = (upload.config ?? {}) as MediaPluginConfig;
  const blossom = uploadTargets(config, await userServers(config)).flatMap((target) =>
    target.type === 'blossom' ? [target.server] : []
  );
  const { encrypted, secret } = await encryptFile(new Uint8Array(await file.arrayBuffer()));
  const uploaded = await uploadBlobs(
    [{ data: encrypted, type: 'application/octet-stream' }],
    blossom.length > 0 ? blossom : ANY_FILE_SERVERS.slice(0, 1),
    sign,
    ANY_FILE_SERVERS
  );
  if (!uploaded.success) throw uploaded.error;
  const server = uploaded.data[0]?.servers[0] ?? '';
  const url = encryptedFileUrl(blobUrl(server, secret.x), secret, extensionFor(upload));
  const [{ alt }, dim] = [mediaFileOf(upload.url), await mediaDim(file)];
  rememberMediaFile({
    url,
    type: upload.type,
    sha256: secret.x,
    size: encrypted.length,
    ...(dim ? { dim } : {}),
    ...(alt ? { alt } : {}),
  });
  return url;
}
