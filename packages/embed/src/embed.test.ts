import { describe, expect, it } from 'vitest';
import { EMBED_COMPONENTS, embedForEvent } from './components';
import { buildEmbed, buildPage, embedPermissions } from './embed';

const ok = <T>(result: { success: true; data: T } | { success: false; error: Error }): T => {
  if (!result.success) throw result.error;
  return result.data;
};

describe('buildEmbed', () => {
  it.each(EMBED_COMPONENTS.map((c) => [c.id, c] as const))('makes a snippet for %s', (id, c) => {
    const snippet = ok(buildEmbed({ component: id, attributes: { address: 'x' } }));
    expect(snippet).toContain(`<${c.tagName} address="x"></${c.tagName}>`);
    expect(snippet).toContain('/split/base.js');
    if (c.module) expect(snippet).toContain(`/split/${c.module}.js`);
  });

  it('escapes values and refuses event handlers', () => {
    const attributes = { search: '"><script>alert(1)</script>' };
    expect(ok(buildEmbed({ component: 'feed', attributes }))).not.toContain('<script>alert');
    const quotes = { a: `["it's"]`, b: `' onclick="x` };
    expect(ok(buildEmbed({ component: 'feed', attributes: quotes }))).toContain(
      `a='["it&#39;s"]' b='&#39; onclick="x'>`
    );
    for (const name of ['onclick', 'OnLoad', 'a b', 'x>']) {
      expect(buildEmbed({ component: 'feed', attributes: { [name]: '1' } }).success).toBe(false);
    }
    expect(buildEmbed({ component: 'nope', attributes: {} }).success).toBe(false);
  });

  it('takes only a web address as its CDN (#705 review)', () => {
    for (const cdn of ['javascript:alert(1)', '"><script>x</script>', 'data:text/javascript,x'])
      expect(buildEmbed({ component: 'feed', attributes: {}, cdn }).success).toBe(false);
    expect(
      buildEmbed({ component: 'feed', attributes: {}, cdn: 'https://cdn.example' }).success
    ).toBe(true);
  });

  it('loads sync and the offline cache only when asked', () => {
    const plain = ok(buildEmbed({ component: 'feed', attributes: {} }));
    expect(plain).not.toMatch(/sync\.js|startOfflineCache|nostr-bridge/);
    const full = ok(
      buildEmbed({ component: 'feed', attributes: {}, sync: true, offline: true, signIn: true })
    );
    expect(full).toMatch(/nostr-bridge/);
    expect(full).toMatch(/startOfflineCache\(\);\nstartEvolustrSync/);
    expect(full).toContain('data-permissions="posting,uploads,sync"');
  });
});

describe('embedPermissions', () => {
  it('names the signer groups the component uses, only with sign-in', () => {
    expect(embedPermissions({ component: 'composer', attributes: {} })).toEqual([]);
    expect(embedPermissions({ component: 'composer', attributes: {}, signIn: true })).toEqual([
      'posting',
      'uploads',
      'lists',
    ]);
    expect(
      embedPermissions({ component: 'chat', attributes: {}, signIn: true, sync: true })
    ).toEqual(['uploads', 'chats', 'marmot', 'sync']);
  });
});

describe('buildPage', () => {
  const embed = { component: 'feed', attributes: { limit: '5', authors: '["a"]' } };

  it('is the same for the same options, in any order', () => {
    const other = { component: 'feed', attributes: { authors: '["a"]', limit: '5' } };
    expect(buildPage(embed, { title: 'T' })).toEqual(buildPage(other, { title: 'T' }));
  });

  it('writes the link preview, unless turned off', () => {
    const page = { title: 'Tom & "Jerry"', image: 'https://a.example/b.jpg' };
    const html = ok(buildPage(embed, page))[0]?.content ?? '';
    expect(html).toContain('og:title" content="Tom &amp; &quot;Jerry&quot;"');
    expect(html).toContain('og:image" content="https://a.example/b.jpg"');
    expect(ok(buildPage(embed, { ...page, preview: false }))[0]?.content).not.toContain('og:');
  });

  it('refuses links that run code', () => {
    const source = { label: 'x', url: 'javascript:alert(1)' };
    expect(buildPage(embed, { title: 'T', source }).success).toBe(false);
    expect(buildPage(embed, { title: 'T', openIn: 'data:text/html,x' }).success).toBe(false);
    const html = ok(buildPage(embed, { title: 'T', openIn: 'https://a.example/</script>' }))[0];
    expect(html?.content).not.toContain('a.example/</script>');
  });

  it('adds the files an installable page needs', () => {
    const built = ok(buildPage(embed, { title: 'T', installable: true }));
    expect(built.map((f) => f.path)).toEqual([
      '/index.html',
      '/manifest.webmanifest',
      '/icon.svg',
      '/sw.js',
    ]);
    const sw = built.find((f) => f.path === '/sw.js')?.content ?? '';
    expect(sw).toContain('StufftrPwa.startServiceWorker');
    expect(sw).toContain('StufftrPwa.precachePlan');
    expect(sw).not.toContain('NostrPostPwa');
  });
});

describe('embedForEvent', () => {
  const event = { id: 'e1', kind: 1, pubkey: 'p', tags: [['d', 'x']] };

  it('picks the component by kind', () => {
    expect(embedForEvent(event)).toMatchObject({
      component: 'feed',
      attributes: { ids: '["e1"]' },
    });
    expect(embedForEvent({ ...event, kind: 31923 })).toEqual({
      component: 'event',
      attributes: { address: '31923:p:x' },
    });
    expect(embedForEvent({ ...event, kind: 30078 }).component).toBe('item');
  });
});
