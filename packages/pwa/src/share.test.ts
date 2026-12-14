import { describe, expect, it } from 'vitest';
import { buildWebManifest, shareTargetEntry, themeColorMeta } from './manifest';
import { precachePlan, shellFiles } from './precache';
import { isEmptyShare, parseSharedForm, sharedLinks, sharedText } from './share';
import { clearShareActions, registerShareAction, shareActionsFor } from './shareActions';

describe('web app manifest', () => {
  it('takes its colors from the tokens and adds a share target when asked', () => {
    const manifest = buildWebManifest({
      name: 'Gigs',
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }],
      shareTarget: true,
    });
    expect(manifest).toMatchObject({
      name: 'Gigs',
      short_name: 'Gigs',
      start_url: './',
      scope: './',
      display: 'standalone',
      share_target: { action: 'share-target', method: 'POST' },
    });
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    const brand = buildWebManifest({
      name: 'x',
      icons: [],
      tokens: { color: { surface: '#102030' } },
    });
    expect(brand.theme_color).toBe('#102030');
    expect(themeColorMeta().map((m) => m.media)).toEqual([
      '(prefers-color-scheme: light)',
      '(prefers-color-scheme: dark)',
    ]);
  });

  it('accepts links and text only when no file types are given', () => {
    expect(shareTargetEntry({ accept: [] }).params).not.toHaveProperty('files');
  });
});

describe('shares', () => {
  it('come from the posted form, without empty fields or files', () => {
    const form = new FormData();
    form.set('title', ' ');
    form.set('text', 'Gig tonight https://example.com/e/1.');
    form.append('files', new File(['x'], 'poster.jpg', { type: 'image/jpeg' }));
    form.append('files', new File([], 'empty.jpg'));
    const payload = parseSharedForm(form);
    expect(payload.title).toBeUndefined();
    expect(payload.files.map((f) => [f.name, f.type])).toEqual([['poster.jpg', 'image/jpeg']]);
    expect(sharedLinks(payload)).toEqual(['https://example.com/e/1']);
    expect(isEmptyShare(payload)).toBe(false);
    expect(isEmptyShare({ files: [] })).toBe(true);
  });

  it('read as one text, the link once', () => {
    expect(sharedText({ title: 'A gig', text: 'Tonight', url: 'https://x.io', files: [] })).toBe(
      'A gig\nTonight\nhttps://x.io'
    );
    expect(sharedText({ text: 'See https://x.io', url: 'https://x.io', files: [] })).toBe(
      'See https://x.io'
    );
  });
});

describe('app shell', () => {
  it('keeps the built files, not maps, the worker or the manifest, and always the start page', () => {
    expect(
      shellFiles(['index.html', 'assets/a.js', 'assets/a.js.map', 'sw.js', 'manifest.webmanifest'])
    ).toEqual(['assets/a.js', 'index.html']);
    expect(precachePlan(['index.html'], 'abc', 'gigs')).toEqual({
      cacheName: 'stufftr-pwa:gigs:abc',
      urls: ['./', 'index.html'],
    });
  });
});

describe('share actions (#563)', () => {
  it('filters by accepts and puts the last-used action first', () => {
    clearShareActions();
    const stopA = registerShareAction({
      id: 'gig',
      label: 'Add a gig',
      run: () => {},
    });
    const stopB = registerShareAction({
      id: 'chat',
      label: 'Send to chat',
      accepts: (p) => p.files.length > 0 || Boolean(p.text),
      run: () => {},
    });
    const stopC = registerShareAction({
      id: 'image-only',
      label: 'Image tool',
      accepts: (p) => p.files.some((f) => f.type.startsWith('image/')),
      run: () => {},
    });

    const textOnly = { text: 'hello', files: [] };
    expect(shareActionsFor(textOnly).map((a) => a.id)).toEqual(['gig', 'chat']);
    expect(shareActionsFor(textOnly, 'chat').map((a) => a.id)).toEqual(['chat', 'gig']);
    expect(shareActionsFor({ files: [] })).toEqual([]);

    stopA();
    stopB();
    stopC();
  });
});
