/** Custom emoji (NIP-30, #309) in a public channel, from the user's list, on the local relay */
import { expect, test } from './support/fixtures';
import { seedEvent } from './support/seed';

const PICTURES = 'https://emoji.example';
const now = () => Math.floor(Date.now() / 1000);
/** A green square */
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" rx="8" fill="#3a8f4d"/></svg>';

test('The user’s own emoji: after a colon, in the picker, in messages and as a reaction', async ({
  page,
  signIn,
  keys,
  relay,
  shot,
}) => {
  await page.route(`${PICTURES}/**`, (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: SVG })
  );
  const at = now() - 100;
  const channel = seedEvent(relay, keys.b, {
    kind: 40,
    created_at: at,
    tags: [],
    content: JSON.stringify({ name: 'Town', about: '', picture: '' }),
  });
  seedEvent(relay, keys.b, {
    kind: 42,
    created_at: at + 1,
    tags: [
      ['e', channel.id, '', 'root'],
      ['emoji', 'wave', `${PICTURES}/wave.svg`],
    ],
    content: 'Hello :wave: **all** and :unknown:',
  });
  seedEvent(relay, keys.b, {
    kind: 30030,
    created_at: at,
    tags: [
      ['d', 'trams'],
      ['emoji', 'tram_green', `${PICTURES}/tram.svg`],
    ],
    content: '',
  });
  seedEvent(relay, keys.a, {
    kind: 10030,
    created_at: at,
    tags: [
      ['emoji', 'soapbox', `${PICTURES}/soapbox.svg`],
      ['a', `30030:${keys.b.pubkey}:trams`],
    ],
    content: '',
  });

  await signIn(keys.a);
  await page.route('**/channel-page', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<link rel="stylesheet" href="/stufftr.css"><body style="margin:0"><str-chat style="height:100vh" transport="nip28" target="${channel.id}"></str-chat><script type="module" src="/split/chat.js"></script></body>`,
    })
  );
  await page.goto('/channel-page');
  const chat = page.locator('str-chat');
  const greeting = chat.locator('.bubble', { hasText: 'Hello' });
  await expect(greeting.getByRole('img', { name: ':wave:' })).toBeVisible();
  await expect(greeting).toContainText(':unknown:');

  const box = chat.getByRole('textbox', { name: 'Message', exact: true });
  await box.click();
  await page.keyboard.type('Tram :tram');
  const option = chat.getByRole('option', { name: ':tram_green:' });
  await expect(option).toBeVisible();
  await shot('after a colon');
  await option.click();
  await expect(box).toHaveText(/Tram :tram_green:/);
  await chat.getByRole('button', { name: 'Send', exact: true }).click();
  const sent = chat.locator('.bubble', { hasText: 'Tram' });
  await expect(sent.getByRole('img', { name: ':tram_green:' })).toBeVisible();
  await expect
    .poll(() => relay.events().find((e) => e.content.startsWith('Tram'))?.tags)
    .toContainEqual(['emoji', 'tram_green', `${PICTURES}/tram.svg`]);

  await chat
    .getByRole('button', { name: /^Message options|^Options/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'React with another emoji' }).click();
  await page.getByRole('combobox', { name: 'Search' }).fill('soapbox');
  await page.getByRole('option', { name: /soapbox/ }).click();
  await expect(chat.locator('.reactions').getByRole('img', { name: ':soapbox:' })).toBeVisible();
  await expect
    .poll(() => relay.events().find((e) => e.kind === 7)?.tags)
    .toContainEqual(['emoji', 'soapbox', `${PICTURES}/soapbox.svg`]);
  await shot('in messages and as a reaction');
});
