/** #124: zapping a post from its menu and a person with `StrZap`, and who zapped them */
import { finalizeEvent } from 'nostr-tools/pure';
import { testInvoice } from '../../packages/plugin-payment/src/invoice.testHelpers';
import { menuItem, openDemo, openMenu, pasteManifest } from './support/demo';
import { expect, itemOf, test } from './support/fixtures';
import { seedEvent } from './support/seed';
import { throwawayKey } from './support/testSigner';

/** A feed of one person's posts, and a button to zap them */
const manifest = (pubkey: string, npub: string) => ({
  $schema: 'stufftr:manifest@0.1.0',
  id: 'test-zaps',
  version: '0.1.0',
  metadata: { name: 'Test zaps' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: { type: 'StrSection', props: { label: 'Zaps' }, children: ['zap', 'feed'] },
          zap: { type: 'StrZap', props: { to: npub }, children: [] },
          feed: { type: 'StrFeed', props: { kinds: [1], filters: [{ authors: [pubkey] }] } },
        },
      },
    },
  ],
});

test('A post is zapped from its menu, which shows who zapped it', async ({
  page,
  relay,
  keys,
  signIn,
  shot,
}) => {
  const service = throwawayKey();
  const now = Math.floor(Date.now() / 1000);
  const seed = (
    key: typeof keys.a,
    kind: number,
    content: string,
    tags: string[][] = [],
    ago = 100
  ) => seedEvent(relay, key, { kind, content, tags, created_at: now - ago });
  seed(keys.b, 0, JSON.stringify({ name: 'Ann', lud16: 'ann@wallet.example' }));
  seed(keys.a, 0, JSON.stringify({ name: 'Ben' }));
  const post = seed(keys.b, 1, 'A post worth a zap');

  /** The receipt a service publishes for a paid request */
  const receipt = (request: { tags: string[][] }, bolt11: string, key = service, ago = 100) => {
    const about = request.tags.filter(([name]) => name === 'p' || name === 'e');
    const proof = [
      ['bolt11', bolt11],
      ['description', JSON.stringify(request)],
    ];
    seed(key, 9735, '', [...about, ...proof], ago);
  };
  const paid = finalizeEvent(
    {
      kind: 9734,
      content: 'Well said',
      created_at: now - 200,
      tags: [
        ['p', keys.b.pubkey],
        ['e', post.id],
      ],
    },
    keys.a.secret
  );
  receipt(paid, 'lnbc5000n1pexample0qqqqq');
  // Somebody else's "receipt": anyone can publish one
  receipt(paid, 'lnbc90m1pexample0qqqqq', throwawayKey());

  // The Lightning service: its parameters, and an invoice that is paid at once
  let asked: { tags: string[][] } | undefined;
  await page.route('https://wallet.example/**', async (route) => {
    const url = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': '*' };
    if (url.pathname !== '/pay')
      return route.fulfill({
        headers,
        json: {
          tag: 'payRequest',
          callback: 'https://wallet.example/pay',
          minSendable: 1000,
          maxSendable: 1_000_000_000,
          metadata: '[]',
          allowsNostr: true,
          nostrPubkey: service.pubkey,
        },
      });
    asked = JSON.parse(url.searchParams.get('nostr') ?? '');
    const pr = testInvoice();
    // Dated after the request, however long the page took to open
    if (asked) receipt(asked, pr, service, -60);
    return route.fulfill({ headers, json: { pr } });
  });

  await signIn(keys.a);
  await openDemo(page, { keeper: false });
  const preview = await pasteManifest(page, manifest(keys.b.pubkey, keys.b.npub));
  const shown = itemOf(preview, 'A post worth a zap', 'More');
  await openMenu(shown);
  await shot('menu');
  await menuItem(shown, 'Zap').click();
  const zap = shown.locator('str-zap');
  await expect(zap.getByText('500 sats in 1 zap')).toBeVisible();
  await expect(zap.getByText('Ben')).toBeVisible();
  await expect(zap.getByText('Well said')).toBeVisible();
  await shot('who zapped');

  await zap.getByRole('button', { name: 'Pay or zap a set amount' }).click();
  await zap.getByRole('button', { name: /Zap 21 sats/ }).click();
  await expect(zap.getByText('Zap received. Thank you!')).toBeVisible();
  await expect(zap.getByText('521 sats in 2 zaps')).toBeVisible();
  expect(asked?.tags).toEqual(
    expect.arrayContaining([
      ['p', keys.b.pubkey],
      ['e', post.id],
      ['k', '1'],
      ['amount', '21000'],
    ])
  );
  await shot('zapped');
  await page.keyboard.press('Escape');

  // The person: their posts' zaps count too
  const person = preview.locator('str-zap').first();
  await person.getByRole('button', { name: 'Zap', exact: false }).first().click();
  await expect(person.getByText('521 sats in 2 zaps')).toBeVisible();
  await shot('person');
});
