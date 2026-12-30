// @vitest-environment happy-dom
import type { StrLightbox } from '@stufftr/ui/web/lightbox';
import { afterEach, expect, it, vi } from 'vitest';
import type { Chat } from '../chat';
import type { Attachment, ChatMessage } from '../types';
import type { StrChatFile } from './fileElement';
import './fileElement';

const fileUrl = vi.hoisted(() => vi.fn());
vi.mock('../browser/sendFile', () => ({ fileUrl, loadFile: vi.fn() }));
fileUrl.mockImplementation(async (_chat, _message, { url }: Attachment) => ({
  success: true,
  data: `blob:${url}`,
}));

const [me, ann] = ['a'.repeat(64), 'b'.repeat(64)];
const message = (id: string, pubkey: string, type?: string): ChatMessage =>
  ({
    ...{ id, pubkey, conversation: 'c', kind: 14, created_at: Number(id), content: '' },
    ...{ tags: [], state: 'sent', type },
  }) as unknown as ChatMessage;
const fileOf = (m: ChatMessage): Attachment[] => {
  const { type } = m as unknown as { type?: string };
  return type ? [{ url: `https://files.example/${m.id}`, type } as Attachment] : [];
};

const chatOf = (messages: ChatMessage[]): Chat =>
  ({
    pubkey: me,
    transports: [{ id: 'nip17', level: 'basic' }],
    conversation: () => ({ transport: 'nip17' }),
    messages: () => messages,
    attachments: fileOf,
    nicknames: () => ({ [ann]: 'Ann' }),
  }) as unknown as Chat;

const sent = [
  message('1', ann, 'image/png'),
  message('2', ann, 'application/pdf'),
  message('3', ann, 'image/jpeg'),
];

/** Opens the photo of `opened` in a chat of these messages */
async function openPhoto(messages: ChatMessage[], opened: ChatMessage): Promise<StrLightbox> {
  const row = Object.assign(document.createElement('str-chat-file'), {
    ...{ chat: chatOf(messages), message: opened, attachment: fileOf(opened)[0], auto: true },
  }) as StrChatFile;
  document.body.append(row);
  const photo = () => row.shadowRoot?.querySelector<HTMLButtonElement>('button.photo');
  await vi.waitFor(() => expect(photo()).toBeTruthy());
  fileUrl.mockClear();
  photo()?.click();
  const lightbox = row.shadowRoot?.querySelector('str-lightbox') as StrLightbox;
  await vi.waitFor(() => expect(lightbox._loaded).toBeTruthy());
  return lightbox;
}
afterEach(() => document.body.replaceChildren());

it('goes through the photos of the chat, each loaded when it is shown (#860)', async () => {
  const lightbox = await openPhoto([...sent, message('4', me)], sent[2] as ChatMessage);
  expect(lightbox.slides).toHaveLength(2);
  expect(lightbox._index).toBe(1);
  expect(lightbox.slides[1]?.caption).toContain('Ann · ');
  expect(fileUrl).toHaveBeenCalledTimes(1);
  lightbox._go(-1);
  await vi.waitFor(() => expect(lightbox._loaded).toBe('blob:https://files.example/1'));
  expect(fileUrl).toHaveBeenCalledTimes(2);
});

it('shows a stranger’s photo alone, so their others stay unloaded', async () => {
  const lightbox = await openPhoto(sent, sent[2] as ChatMessage);
  expect(lightbox.slides).toHaveLength(1);
});
