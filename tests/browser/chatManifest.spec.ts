/**
 * A group's own page (#868): set in the chat's Details, it shows in the menu of an app
 * (`docs/components/examples/StrAppNav.json`) of every member, with the chat in it
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { acceptRequest, openChat, openRequest } from './support/chat';
import { expect, test } from './support/fixtures';
import { seedEvent, seedManifest } from './support/seed';
import { throwawayKey, useTestSigner } from './support/testSigner';

test.describe.configure({ timeout: 120_000 });

const APP = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../docs/components/examples/StrAppNav.json'), 'utf8')
);

/** A page with a value the group shares */
const ZINE = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'zine',
  version: '1.0.0',
  metadata: { name: 'Zine page' },
  persist: { '/plan': 'community' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        state: { plan: '' },
        elements: {
          page: { type: 'StrGrid', props: {}, children: ['gigs', 'plans'] },
          gigs: { type: 'StrSection', props: { label: 'Gigs' }, children: ['text'] },
          text: { type: 'StrNotice', props: { text: 'Friday at the club' }, children: [] },
          plans: { type: 'StrSection', props: { label: 'Plans' }, children: ['plan'] },
          plan: {
            type: 'StrCombo',
            props: {
              label: 'Plan',
              single: true,
              options: ['Pub', 'Concert'],
              value: { $bindState: '/plan' },
            },
            children: [],
          },
        },
      },
    },
  ],
};

/** One that is never published */
const PLANS = {
  ...ZINE,
  id: 'our-own-plans',
  metadata: { name: 'Our own plans' },
  body: ZINE.body.map((part) => ({
    ...part,
    spec: {
      ...part.spec,
      elements: {
        ...part.spec.elements,
        gigs: { type: 'StrSection', props: { label: 'Shopping' }, children: ['text'] },
      },
    },
  })),
};

/** The example app over the chat's page, so both use its chats */
async function openApp(page: Page) {
  await page.evaluate(async (spec) => {
    await import(`${location.origin}/split/dashboard.js`);
    const app = Object.assign(document.createElement('str-dashboard'), {
      id: 'app',
      manifest: {
        $schema: 'stufftr:manifest@0.1.0',
        id: 'app',
        version: '1.0.0',
        metadata: { name: 'App' },
        body: [{ format: 'json-render@0.24', spec }],
      },
    });
    app.style.cssText =
      'position:fixed;inset:0;z-index:9999;background:var(--str-color-surface);overflow:auto';
    document.body.append(app);
  }, APP);
  return page.locator('#app');
}

test("A group's page shows for every member, with the chat in it (#868)", async ({
  page,
  relay,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  const src = seedManifest(relay, keys.a, ZINE);
  const carol = throwawayKey();
  const created_at = Math.floor(Date.now() / 1000);
  for (const key of [keys.b, carol])
    seedEvent(relay, key, {
      ...{ kind: 10050, created_at, content: '' },
      tags: [['relay', 'wss://inbox.example']],
    });
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const panelB = await openChat(pageB, keys.b);
  const panelA = await openChat(page, keys.a);

  await panelA.getByRole('button', { name: 'New chat' }).click();
  for (const [i, { npub }] of [keys.b, carol].entries()) {
    await page.locator('str-chat-people input[type=search]').fill(npub);
    await expect(page.locator('str-chat-people str-removable-chip')).toHaveCount(i + 1);
  }
  await page.getByRole('textbox', { name: 'Title (for groups)' }).fill('Prague zine');
  await page
    .getByRole('combobox', { name: 'New private chats use' })
    .selectOption({ label: 'NIP-17' });
  await page.getByRole('button', { name: 'Start' }).click();
  const chatA = panelA.locator('str-chat');
  const box = chatA.getByRole('textbox', { name: 'Message' });
  await box.click();
  await box.pressSequentially('Hello all');
  await chatA.getByRole('button', { name: 'Send', exact: true }).click();
  // B doesn't know A
  await openRequest(panelB);
  await acceptRequest(panelB);
  await expect(panelB.getByRole('button', { name: /Prague zine/ }).first()).toBeVisible();

  await chatA.getByRole('button', { name: 'Chat options' }).click();
  await page.getByRole('menuitem', { name: 'Details' }).click();
  await page.getByRole('button', { name: 'Manifest of the group' }).click();
  const setting = page.locator('str-chat-group-manifest');
  // A pasted address is taken at once
  await setting.getByRole('searchbox').fill(src);
  await expect(setting.getByText('Zine page')).toBeVisible();
  await shot('Page set');

  // B: the group is its page now, with the chat in it
  const app = await openApp(pageB);
  const nav = app.locator('str-app-nav').getByRole('navigation');
  await expect(nav.getByText('Gigs')).toBeVisible({ timeout: 20_000 });
  await expect(nav.getByText('Prague zine', { exact: true })).toHaveCount(2);
  await expect(nav.getByText('No chats yet')).toHaveCount(0);
  await shot('Menu of B', pageB);
  await nav.getByText('Plans').click();
  await expect(app.getByRole('combobox', { name: 'Plan' })).toBeVisible();
  // It runs in the group's private space
  const host = () =>
    app.locator('str-dashboard').evaluate((el) => {
      const { space } = (
        el as unknown as { _hostNow: () => { space?: { name: string } } }
      )._hostNow();
      return space?.name;
    });
  await expect.poll(host).toBe('Prague zine');
  await shot('Page of B', pageB);
  const back = app.getByRole('button', { name: 'Back' }).first();
  if (await back.isVisible()) await back.click();
  await nav
    .locator('.entry')
    .filter({ hasText: 'Prague zine' })
    .getByRole('button')
    .first()
    .click();
  await expect(app.locator('str-chat').getByText('Hello all')).toBeVisible();
  await shot('Chat of B', pageB);

  // A draft of A's own, for this group only: B gets it, and no relay does
  const saveDraft = (draft: object) =>
    page.evaluate(async (manifest) => {
      const kit = await import(`${location.origin}/split/dashboard.js`);
      await kit.saveManifestDraft(manifest);
    }, draft);
  await saveDraft(PLANS);
  await setting.getByRole('searchbox').fill(`30078:${keys.a.pubkey}:stufftr:${PLANS.id}`);
  await shot('Draft picked');
  await setting.getByRole('button', { name: 'Give it to this group only' }).click();
  await expect(setting.locator('.manifest')).toContainText('Our own plans');
  await expect(setting.locator('.manifest')).toContainText('Only this group has it');
  await shot('Only the group has it');
  if (await back.isVisible()) await back.click();
  await expect(nav.getByText('Shopping')).toBeVisible({ timeout: 20_000 });
  await nav.getByText('Shopping').click();
  await expect(app.getByText('Friday at the club')).toBeVisible();
  await shot('Only the group has it, B', pageB);

  // The draft changes: the group gets that when A says so
  await saveDraft(JSON.parse(JSON.stringify(PLANS).replace('Shopping', 'Errands')));
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Manifest of the group' }).click();
  await expect(setting.getByText('has changes the group')).toBeVisible();
  await shot('Draft changed');
  if (await back.isVisible()) await back.click();
  await expect(nav.getByText('Shopping')).toBeVisible();
  await setting.getByRole('button', { name: 'Give the group the changes' }).click();
  await expect(nav.getByText('Errands')).toBeVisible({ timeout: 20_000 });
  await expect(setting.getByText('has changes the group')).toHaveCount(0);
  expect(JSON.stringify(relay.events())).not.toContain(PLANS.id);

  // Taken away: the chat is among the others again
  await setting.getByRole('button', { name: 'Remove the manifest' }).click();
  await expect(setting.getByText('The group has no manifest.')).toBeVisible();
  if (await back.isVisible()) await back.click();
  await expect(nav.getByText('Errands')).toHaveCount(0, { timeout: 20_000 });
  await expect(nav.getByText('Prague zine', { exact: true })).toHaveCount(1);
  await expect(nav.getByText('Our own plans')).toHaveCount(0);
  await shot('Without it', pageB);
});
