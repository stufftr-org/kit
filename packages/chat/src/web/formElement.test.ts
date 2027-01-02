// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { typedContent } from '../messages';
import type { MessageDraft } from '../types';
import './formElement';
import type { StrChatForm } from './formElement';

const ADDRESS = `30078:${'a'.repeat(64)}:stufftr:coming`;
const text = { id: 'answer', type: 'string', uiPlugin: 'text', required: true };
const photo = { id: 'photo', type: 'string', uiPlugin: 'media' };
let fields: object[] | undefined;
const fetched = vi.fn();
vi.mock('@stufftr/manifest/lookup', async (original) => ({
  ...(await original<object>()),
  fetchManifestByATag: async (address: string) => {
    fetched(address);
    return fields && { manifest: { id: 'coming', version: '1.0.0', fields } };
  },
}));
afterEach(() => {
  document.body.replaceChildren();
  fetched.mockClear();
});

async function shown(given: object[] | undefined, auto = false) {
  fields = given;
  const form = document.createElement('str-chat-form') as StrChatForm;
  const message = { id: 'q', pubkey: 'ana', content: 'Coming?' };
  Object.assign(form, { address: ADDRESS, message, auto });
  const answers: MessageDraft[] = [];
  form.addEventListener('chat-answer', (e) => answers.push((e as CustomEvent).detail));
  document.body.append(form);
  await form.updateComplete;
  const button = (name: string) =>
    [...(form.shadowRoot?.querySelectorAll('button') ?? [])].find(
      (b) => b.textContent?.trim() === name
    );
  const inputs = () => form.shadowRoot?.querySelector('str-post-fields');
  const problem = () => form.shadowRoot?.querySelector('[role=alert]')?.textContent;
  const send = async () => {
    form.shadowRoot?.querySelector('form')?.dispatchEvent(new Event('submit'));
    await form.updateComplete;
  };
  return { form, answers, button, inputs, problem, send };
}

it('asks relays for the form only when the user opens it', async () => {
  const { button, inputs } = await shown([text]);
  expect(fetched).not.toHaveBeenCalled();
  button('Answer')?.click();
  await vi.waitFor(() => expect(inputs()).toBeTruthy());
  expect(fetched).toHaveBeenCalledWith(ADDRESS);
});

it('sends nothing with "Not now", and can be opened again', async () => {
  const { form, answers, button, inputs } = await shown([text], true);
  await vi.waitFor(() => expect(inputs()).toBeTruthy());
  button('Not now')?.click();
  await form.updateComplete;
  expect(inputs()).toBeNull();
  expect(button('Answer')).toBeTruthy();
  form.requestUpdate();
  await form.updateComplete;
  expect(inputs()).toBeNull();
  expect(answers).toEqual([]);
});

it('sends what was filled in, once it is complete', async () => {
  const { form, answers, inputs, problem, send } = await shown([text], true);
  await vi.waitFor(() => expect(inputs()).toBeTruthy());
  await send();
  expect(problem()).toContain('answer');
  expect(answers).toEqual([]);
  form._values = { answer: 'Yes' };
  await send();
  expect(answers.map(({ content }) => content)).toEqual(['Coming?: Yes']);
  expect(typedContent({ tags: answers[0]?.tags ?? [] })?.data).toEqual({ answer: 'Yes' });
  expect(inputs()).toBeNull();
});

it('says why there is no form: none found, or it asks for a file', async () => {
  const none = await shown(undefined, true);
  await vi.waitFor(() => expect(none.problem()).toContain('No form'));
  const files = await shown([text, photo], true);
  await vi.waitFor(() => expect(files.problem()).toContain('photo or file'));
  expect(files.inputs()).toBeNull();
});

it("shows an app's own form in the input's place, with a way back to the input", async () => {
  const { form, answers, button, inputs, send } = await shown([text], true);
  form.message = undefined;
  form.append(document.createElement('textarea'));
  await vi.waitFor(() => expect(inputs()).toBeTruthy());
  const slot = () => form.shadowRoot?.querySelector('slot');
  expect(slot()).toBeNull();
  form._values = { answer: 'Tea' };
  await send();
  expect(answers[0]?.content).toBe('coming: Tea');
  expect(answers[0]?.tags?.some(([name]) => name === 'q')).toBe(false);
  // Still there, for the next one
  expect(inputs()).toBeTruthy();
  button('Write a message')?.click();
  await form.updateComplete;
  expect(slot()).toBeTruthy();
  button('Fill in the form')?.click();
  await form.updateComplete;
  // A reply or an edit needs the input
  form.aside = true;
  await form.updateComplete;
  expect(slot()).toBeTruthy();
  expect(inputs()).toBeNull();
});
