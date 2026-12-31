/** A form in a chat (#1008), A and B in two browsers, on the local relay */
import { marmotChat } from './support/chat';
import { menuItem } from './support/demo';
import { expect, test } from './support/fixtures';
import { seedManifest } from './support/seed';
import { useTestSigner } from './support/testSigner';

test.describe.configure({ timeout: 120_000 });

/** A form for a chat: its fields don't say where they'd go in an event */
const FORM = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'are-you-coming',
  version: '1.0.0',
  metadata: { name: 'Coming or not' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: { type: 'StrPost', props: {}, children: ['answer', 'guests'] },
          answer: {
            type: 'StrSelect',
            props: {
              label: 'Coming',
              required: true,
              options: [
                { value: 'yes', label: 'Yes, of course' },
                { value: 'no', label: 'No' },
              ],
              value: { $bindState: '/post/answer' },
            },
            children: [],
          },
          guests: {
            type: 'StrNumber',
            props: { type: 'number', label: 'Guests', value: { $bindState: '/post/guests' } },
            children: [],
          },
        },
      },
    },
  ],
};

test('A form under a question: answered, or not now', async ({
  page,
  relay,
  signIn,
  keys,
  secondPage,
  shot,
}) => {
  const address = seedManifest(relay, keys.a, FORM);
  await signIn(keys.a);
  const pageB = await secondPage();
  await useTestSigner(pageB.context(), keys.b);
  const { a, b } = await marmotChat(page, pageB, keys, 'Forms');

  const input = a.panel.locator('str-chat-input');
  await input.getByRole('button', { name: 'Attach' }).click();
  await menuItem(input, 'Send a form').click();
  const ask = input.locator('str-chat-ask-form');
  await ask.getByRole('textbox', { name: 'Question' }).fill('Are you coming?');
  await expect(ask.getByRole('button', { name: 'Send' })).toBeDisabled();
  await ask.getByRole('searchbox').fill(address);
  await expect(ask.getByText('Coming or not')).toBeVisible();
  await shot('asking with a form');
  await ask.getByRole('button', { name: 'Send' }).click();

  // A private chat: the form loads after a click, and the input stays
  const form = b.panel.locator('str-chat-form');
  await expect(form.getByRole('button', { name: 'Answer' })).toBeVisible({ timeout: 20_000 });
  await form.getByRole('button', { name: 'Answer' }).click();
  await expect(form.getByRole('combobox')).toBeVisible();
  await expect(b.panel.locator('str-chat-input')).toBeVisible();
  await shot('form open', pageB);
  await form.getByRole('button', { name: 'Not now' }).click();
  await expect(form.getByRole('combobox')).toHaveCount(0);

  await form.getByRole('button', { name: 'Answer' }).click();
  await form.getByRole('button', { name: 'Send' }).click();
  await expect(form.getByRole('alert')).toBeVisible();
  await form.getByRole('combobox').selectOption({ label: 'Yes, of course' });
  await form.getByRole('spinbutton').fill('2');
  await form.getByRole('button', { name: 'Send' }).click();

  const answer = a.panel.locator('.bubble', { hasText: 'Guests: 2' });
  await expect(answer).toBeVisible({ timeout: 20_000 });
  await expect(answer.getByText('Coming: Yes, of course')).toBeVisible();
  await shot('answer as text');
  await answer.getByRole('button', { name: 'Show details' }).click();
  const view = a.panel.locator('str-chat-lazy str-post');
  await expect(view.getByText('Yes, of course')).toBeVisible();
  await shot('answer with its form');
  await shot('own answer', pageB);

  // An app's own form in the input's place: the way back to the input is always there
  await b.panel.locator('str-chat').evaluate((chat, form) => {
    chat.setAttribute('form', form);
  }, address);
  const own = b.panel.locator('str-chat-form.own-form');
  const box = b.panel.locator('str-chat-input').getByRole('textbox', { name: 'Message' });
  await expect(own.getByRole('combobox')).toBeVisible();
  await expect(box).toBeHidden();
  await shot('own form', pageB);
  await own.getByRole('combobox').selectOption({ label: 'No' });
  await own.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(a.panel.locator('.bubble', { hasText: 'Coming or not Coming: No' })).toBeVisible({
    timeout: 20_000,
  });
  await own.getByRole('button', { name: 'Write a message' }).click();
  await box.click();
  await box.pressSequentially('See you');
  await b.panel.locator('str-chat-input').getByRole('button', { name: 'Send' }).click();
  await expect(a.panel.locator('.bubble', { hasText: 'See you' })).toBeVisible({ timeout: 20_000 });
  await shot('own form folded', pageB);
});
