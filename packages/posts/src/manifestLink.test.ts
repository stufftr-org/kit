/** A link that opens a manifest (#920) */

import type { Envelope } from '@stufftr/manifest/envelope';
import { expect, it } from 'vitest';
import { manifestLink, readManifestLink } from './manifestLink';

const manifest = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'gigs',
  version: '1.0.0',
  metadata: { name: 'Koncerty v Žižkově 🎸' },
  body: [],
} as unknown as Envelope;
const address = `30078:${'a'.repeat(64)}:stufftr:gigs`;

it('holds a manifest that isn’t published', async () => {
  const link = await manifestLink('https://app.example/', manifest);
  expect(link).toMatch(/^https:\/\/app\.example\/#manifest=[\w-]+$/);
  expect(await readManifestLink(link)).toEqual({ success: true, data: { manifest } });
});

it('reads the JSON itself, as an AI writes it into a link', async () => {
  const odd = { ...manifest, metadata: { name: '100% punk + metal & more #1' } };
  const link = `https://app.example/#manifest=${encodeURIComponent(JSON.stringify(odd))}`;
  expect(await readManifestLink(link)).toEqual({ success: true, data: { manifest: odd } });
});

it('names a published one by its address', async () => {
  const link = await manifestLink('https://app.example/?a=1#old', address);
  expect(link).toBe(`https://app.example/?a=1#manifest=${address}`);
  expect(await readManifestLink(link)).toEqual({ success: true, data: { address } });
});

it('says what is wrong with a link, and leaves others alone', async () => {
  expect(await readManifestLink('https://app.example/#/chats')).toBeUndefined();
  expect(await readManifestLink('https://app.example/?manifest=x')).toBeUndefined();
  const link = await manifestLink('https://app.example/', manifest);
  expect(await readManifestLink(link.slice(0, -12))).toMatchObject({ success: false });
  const other = await manifestLink('https://app.example/', { id: 'x' } as unknown as Envelope);
  expect(await readManifestLink(other)).toMatchObject({
    error: new Error('The link holds JSON without a "body" list'),
  });
});

it('does not unpack a text far larger than a manifest', async () => {
  const huge = { ...manifest, note: 'x'.repeat(1_100_000) } as unknown as Envelope;
  const link = await manifestLink('https://app.example/', huge);
  expect(link.length).toBeLessThan(5000);
  expect(await readManifestLink(link)).toMatchObject({ success: false });
});
