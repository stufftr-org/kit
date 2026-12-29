import { describe, expect, it } from 'vitest';
import { withoutMetadata } from './uploadMedia';

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (type: string, ...content: number[][]) => {
  const body = content.flat();
  return [...u32(body.length + 8), ...ascii(type), ...body];
};
const textOf = async (file: Blob) =>
  String.fromCharCode(...new Uint8Array(await file.arrayBuffer()));

describe('withoutMetadata (#776)', () => {
  it('removes where a video was recorded, patching it in place', async () => {
    const movie = [
      ...box('ftyp', ascii('qt  '), u32(0)),
      ...box('moov', box('mvhd', [0, 0, 0, 0]), box('udta', box('©xyz', ascii('+50.08+014.42/')))),
      ...box('mdat', [1, 2, 3]),
    ];
    const file = new File([new Uint8Array(movie)], 'clip.mov', { type: 'video/quicktime' });
    const clean = await withoutMetadata(file);
    expect(clean.size).toBe(file.size);
    expect(clean.type).toBe('video/quicktime');
    expect(await textOf(clean)).not.toContain('+50.08');
    expect(await textOf(clean)).toContain('mvhd');
  });

  it('removes a PNG’s EXIF, and leaves a file without metadata as it is', async () => {
    const chunk = (type: string, data: number[]) => [
      ...u32(data.length),
      ...ascii(type),
      ...data,
      0,
      0,
      0,
      0,
    ];
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const file = new File(
      [new Uint8Array([...png, ...chunk('eXIf', ascii('GPS')), ...chunk('IEND', [])])],
      'shot.png',
      { type: 'image/png' }
    );
    expect(await textOf(await withoutMetadata(file))).not.toContain('GPS');
    const plain = new File([new Uint8Array([...png, ...chunk('IEND', [])])], 'plain.png', {
      type: 'image/png',
    });
    expect(await withoutMetadata(plain)).toBe(plain);
  });
});
