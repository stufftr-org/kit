import { encryptedFileUrl } from '@stufftr/core/nostr/encryptedFile';
import { deferUpload, forgetDeferredUploads } from '@stufftr/local';
import { expect, it } from 'vitest';
import { unencryptedFilesIn } from './unencryptedFiles';

const hash = 'a'.repeat(64);
const key = { algorithm: 'aes-gcm', key: hash, nonce: 'b'.repeat(24) } as const;

it('finds the files of a private post that anyone could open (#790)', () => {
  const waiting = `https://mine.example/${'c'.repeat(64)}.jpg`;
  const upload = { fileKey: 'k', sha256: '', url: waiting, server: '', type: '', size: 1 };
  deferUpload(upload, new Blob(['x']));
  const values = {
    text: `See https://a.example/pub.jpg and https://example.com/page, ${waiting}`,
    photos: ['https://a.example/pub.jpg', `https://b.example/${hash}`, 'pending:abc.jpg'],
    row: [{ photo: encryptedFileUrl(`https://b.example/${hash}`, key, 'jpg'), rating: 4 }],
  };
  expect(unencryptedFilesIn(values)).toEqual([
    'https://a.example/pub.jpg',
    `https://b.example/${hash}`,
  ]);
  forgetDeferredUploads([waiting]);
});
