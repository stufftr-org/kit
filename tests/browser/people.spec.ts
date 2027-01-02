/** #42, #502, #617: a person's card, following them, and scanning their QR code */
import { openDemo, pasteManifest } from './support/demo';
import { expect, test } from './support/fixtures';
import { seedEvent } from './support/seed';

/** A person's card, and "Scan a QR code" */
const page = (person: string) => ({
  $schema: 'stufftr:manifest@0.1.0',
  id: 'test-people',
  version: '0.1.0',
  metadata: { name: 'Test people' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: { type: 'StrSection', props: { label: 'People' }, children: ['card', 'scan'] },
          card: { type: 'StrPerson', props: { person }, children: [] },
          scan: { type: 'StrPersonScan', props: { chatLink: '#chat={npub}' }, children: [] },
        },
      },
    },
  ],
});

test('A QR code is scanned from an image and with the camera, and the person followed', async ({
  page: tab,
  relay,
  keys,
  signIn,
  shot,
}) => {
  const created_at = Math.floor(Date.now() / 1000) - 100;
  const profile = { name: 'Ann', about: 'I write about beer', website: 'https://ann.example/' };
  seedEvent(relay, keys.b, { kind: 0, created_at, content: JSON.stringify(profile), tags: [] });
  const friend = ['p', 'f'.repeat(64), '', 'An old friend'];
  seedEvent(relay, keys.a, { kind: 3, created_at, content: 'kept', tags: [friend] });
  await signIn(keys.a);
  await openDemo(tab, { keeper: false });
  const preview = await pasteManifest(tab, page(keys.b.pubkey));

  const card = preview.locator('str-person').first();
  await expect(card.getByText('I write about beer')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();
  await shot('card');
  // Zap comes from the payment plugin; they have no Lightning address, which it says
  await card.getByRole('button', { name: '⚡ Zap' }).click();
  const zap = card.locator('str-zap str-lightning');
  await expect(zap).toContainText('This profile has no Lightning address');
  await expect(zap).not.toContainText('Loading');
  await shot('zap');
  await tab.keyboard.press('Escape');
  await card.getByRole('button', { name: 'QR code', exact: true }).click();
  const code = card.locator('str-qr [part=image]');
  await expect(code).toBeVisible();
  await shot('qr code');
  const image = await code.screenshot();
  await tab.keyboard.press('Escape');

  const scan = preview.locator('str-person-scan');
  await scan.getByRole('button', { name: 'Scan a QR code' }).click();
  await expect(scan.getByText('The camera can’t be used here')).toBeVisible();
  await shot('scanner');
  await scan
    .locator('input[type=file]')
    .setInputFiles({ name: 'code.png', mimeType: 'image/png', buffer: image });
  const found = scan.locator('str-person');
  await expect(found.getByText('I write about beer')).toBeVisible();
  await expect(found.getByRole('link', { name: 'Start chat' })).toHaveAttribute(
    'href',
    /#chat=npub1/
  );
  await found.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(found.getByRole('button', { name: 'Following' })).toBeVisible();
  await shot('found');
  const lists = relay.events().filter((e) => e.kind === 3);
  const newest = lists.sort((a, b) => b.created_at - a.created_at)[0];
  expect([newest?.content, newest?.tags]).toEqual(['kept', [friend, ['p', keys.b.pubkey]]]);

  // The camera: a canvas with the code on it plays its picture
  await tab.evaluate(async (png) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${png}`;
    await picture.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
    const draw = () => {
      const context = canvas.getContext('2d');
      context?.fillRect(0, 0, 640, 480);
      context?.drawImage(picture, 160, 80, 320, 320);
    };
    setInterval(draw, 50);
    navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(20);
  }, image.toString('base64'));
  await scan.getByRole('button', { name: 'Scan another' }).click();
  await expect(found.getByRole('button', { name: 'Following' })).toBeVisible();

  await tab.keyboard.press('Escape');
  await card.getByRole('button', { name: 'Following' }).click();
  await expect(card.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();
});
