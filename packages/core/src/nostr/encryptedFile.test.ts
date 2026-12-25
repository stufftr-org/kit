import { describe, expect, it } from 'vitest';
import {
  decryptFile,
  encryptedFileUrl,
  encryptFile,
  fileSecretOf,
  fileSecretTags,
  readEncryptedFileUrl,
} from './encryptedFile';
import { tokenizeNoteContent } from './noteContent';

// Core has no DOM or Node types for TextEncoder
const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const textOf = (data: Uint8Array) => String.fromCharCode(...data);

describe('encrypted files', () => {
  const file = bytes('a photo');

  it('are read with what the message carries', async () => {
    const { encrypted, secret } = await encryptFile(file);
    expect(textOf(encrypted)).not.toContain('a photo');
    const read = fileSecretOf(fileSecretTags(secret));
    if (!read) throw new Error('no secret');
    expect(textOf(await decryptFile(encrypted, read))).toBe('a photo');
  });

  it('are read with the key behind their URL, also in a text', async () => {
    const { encrypted, secret } = await encryptFile(file);
    const url = `https://blobs.example/${secret.x}`;
    const withKey = encryptedFileUrl(url, secret, 'jpg');
    const read = readEncryptedFileUrl(withKey);
    expect(read).toMatchObject({ url, extension: 'jpg' });
    if (!read) throw new Error('not read');
    expect(textOf(await decryptFile(encrypted, read.secret))).toBe('a photo');
    expect(tokenizeNoteContent(`Look: ${withKey}.`)[1]).toEqual({
      type: 'url',
      url: withKey,
      media: 'image',
    });
    for (const other of [url, `${url}#x`, `${url}#aes-gcm.12.34.jpg`, 'javascript:alert(1)']) {
      expect(readEncryptedFileUrl(other)).toBeUndefined();
    }
  });

  it('are refused when changed', async () => {
    const { encrypted, secret } = await encryptFile(file);
    encrypted[0] = (encrypted[0] ?? 0) ^ 1;
    await expect(decryptFile(encrypted, secret)).rejects.toThrow('changed');
    await expect(decryptFile(encrypted, { ...secret, x: '' })).rejects.toThrow();
  });
});
