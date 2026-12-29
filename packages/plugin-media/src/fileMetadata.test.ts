import { describe, expect, it } from 'vitest';
import { bmffMetadataEdits, stripBmffMetadata } from './bmffMetadata';
import { stripFileMetadata, stripPngMetadata, stripWebpMetadata } from './fileMetadata';

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const le32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const bytes = (...parts: number[][]) => new Uint8Array(parts.flat());
const text = (data: Uint8Array) => String.fromCharCode(...data);
const GPS = ascii('GPS 50.08N 14.42E');

describe('PNG metadata (#776)', () => {
  const chunk = (type: string, data: number[]) => [
    ...u32(data.length),
    ...ascii(type),
    ...data,
    0,
    0,
    0,
    0,
  ];
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const ihdr = chunk('IHDR', Array(13).fill(1));
  const idat = chunk('IDAT', [9, 9, 9]);
  const iend = chunk('IEND', []);

  it('drops eXIf and text chunks (XMP), keeping the image', () => {
    const png = bytes(
      signature,
      ihdr,
      chunk('eXIf', GPS),
      chunk('iTXt', [...ascii('XML:com.adobe.xmp'), 0, ...GPS]),
      idat,
      iend
    );
    const { bytes: out, removed } = stripPngMetadata(png);
    expect(removed).toBe(true);
    expect(out).toEqual(bytes(signature, ihdr, idat, iend));
    expect(text(out)).not.toContain('GPS');
  });

  it('leaves a PNG without metadata as it is', () => {
    const png = bytes(signature, ihdr, idat, iend);
    expect(stripPngMetadata(png)).toEqual({ bytes: png, removed: false });
  });
});

describe('WebP metadata (#776)', () => {
  const chunk = (type: string, data: number[]) => [
    ...ascii(type),
    ...le32(data.length),
    ...data,
    ...(data.length % 2 ? [0] : []),
  ];
  const riff = (...chunks: number[][]) => {
    const body = chunks.flat();
    return bytes(ascii('RIFF'), le32(body.length + 4), ascii('WEBP'), body);
  };

  it('drops EXIF and XMP, fixing the RIFF size and the VP8X flags', () => {
    const vp8x = chunk('VP8X', [0x0c, 0, 0, 0, 1, 0, 0, 1, 0, 0]);
    const vp8 = chunk('VP8 ', [7, 7, 7, 7]);
    const webp = riff(vp8x, vp8, chunk('EXIF', GPS), chunk('XMP ', GPS));
    const { bytes: out, removed } = stripWebpMetadata(webp);
    expect(removed).toBe(true);
    expect(text(out)).not.toContain('GPS');
    expect(new DataView(out.buffer).getUint32(4, true)).toBe(out.length - 8);
    expect(out[20]).toBe(0);
    expect(out.length).toBe(12 + vp8x.length + vp8.length);
  });
});

/** An ISO media box */
const box = (type: string, ...content: number[][]) => {
  const body = content.flat();
  return [...u32(body.length + 8), ...ascii(type), ...body];
};
const fullBox = (type: string, version: number, ...content: number[][]) =>
  box(type, [version, 0, 0, 0], ...content);

describe('video metadata (#776)', () => {
  it('makes the movie’s and tracks’ user data and metadata free boxes, sizes kept', () => {
    const ftyp = box('ftyp', ascii('qt  '), u32(0), ascii('qt  '));
    const moov = box(
      'moov',
      box('mvhd', Array(20).fill(0)),
      box('udta', box('©xyz', GPS)),
      box('meta', box('keys', ascii('com.apple.quicktime.location.ISO6709')), box('ilst', GPS)),
      box('trak', box('tkhd', Array(20).fill(0)), box('udta', GPS))
    );
    const mdat = box('mdat', [1, 2, 3, 4, 5]);
    const mov = bytes(ftyp, moov, mdat);
    const { bytes: out, removed } = stripBmffMetadata(mov);
    expect(removed).toBe(true);
    expect(out.length).toBe(mov.length);
    expect(text(out)).not.toMatch(/udta|meta|GPS|ISO6709/);
    expect(text(out)).toContain('mvhd');
    expect(text(out)).toContain('tkhd');
    expect(out.subarray(out.length - 5)).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
  });

  it('leaves a video without metadata as it is', () => {
    const mp4 = bytes(box('ftyp', ascii('isom'), u32(0)), box('moov', box('mvhd', [0])));
    expect(bmffMetadataEdits(mp4)).toEqual([]);
  });
});

describe('HEIC / AVIF metadata (#776)', () => {
  it('zeros the Exif item where it is stored, keeping the image item', () => {
    const infe = (id: number, type: string) =>
      fullBox('infe', 2, u16(id), u16(0), ascii(type), [0]);
    const iinf = fullBox('iinf', 0, u16(2), infe(1, 'hvc1'), infe(2, 'Exif'));
    // offsets are filled in once the layout is known
    const iloc = (imageAt: number, exifAt: number) =>
      fullBox(
        'iloc',
        0,
        [0x44, 0x00],
        u16(2),
        [...u16(1), ...u16(0), ...u16(1), ...u32(imageAt), ...u32(4)],
        [...u16(2), ...u16(0), ...u16(1), ...u32(exifAt), ...u32(GPS.length)]
      );
    const ftyp = box('ftyp', ascii('heic'), u32(0), ascii('mif1'), ascii('heic'));
    const meta = (imageAt: number, exifAt: number) =>
      fullBox('meta', 0, fullBox('hdlr', 0, Array(16).fill(0)), iinf, iloc(imageAt, exifAt));
    const head = ftyp.length + meta(0, 0).length + 8;
    const heic = bytes(ftyp, meta(head, head + 4), box('mdat', [7, 7, 7, 7], GPS));
    const { bytes: out, removed } = stripBmffMetadata(heic);
    expect(removed).toBe(true);
    expect(out.length).toBe(heic.length);
    expect(text(out)).not.toContain('GPS');
    expect(out.subarray(head, head + 4)).toEqual(new Uint8Array([7, 7, 7, 7]));
  });
});

describe('stripFileMetadata', () => {
  it('reads the format from the bytes, and leaves others unchanged', () => {
    const gif = bytes(ascii('GIF89a'), GPS);
    expect(stripFileMetadata(gif)).toEqual({ bytes: gif, removed: false });
    expect(stripFileMetadata(new Uint8Array())).toEqual({
      bytes: new Uint8Array(),
      removed: false,
    });
  });
});
