// @vitest-environment happy-dom
import { clearDryRunEntries, isDryRunFile, setDryRun } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Chat } from '../chat';
import { encryptedFiles } from '../files';
import type { ChatFile, ChatMessage, Conversation, MessageDraft } from '../types';
import { loadFile, sendFile } from './sendFile';

vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchBlossomServers: async () => [],
}));

const conversation = { id: 'c' } as Conversation;

afterEach(() => {
  clearDryRunEntries();
  setDryRun(false);
  vi.unstubAllGlobals();
});

describe("a chat's file in test mode (#827)", () => {
  it('stays on the device, encrypted, and opens there; no server is asked', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    vi.stubGlobal('XMLHttpRequest', fetched);
    setDryRun(true);
    const signEvent = vi.fn();
    const chat = {
      pubkey: 'me',
      signer: { signEvent },
      prepareFile: async (_id: string, file: ChatFile) => ({
        success: true,
        data: await encryptedFiles.prepare(conversation, file),
      }),
      send: async (_id: string, draft: MessageDraft) => ({
        success: true,
        data: { ...draft, id: 'm1', pubkey: 'me', conversation: 'c' },
      }),
      openFile: async (message: ChatMessage, data: Uint8Array) => ({
        success: true,
        data: await encryptedFiles.open(conversation, message, data),
      }),
    } as unknown as Chat;
    const file = new File(['a photo'], 'a.txt', { type: 'text/plain' });
    const sent = await sendFile(chat, 'c', file);
    if (!sent.success) throw sent.error;
    const [attachment] = encryptedFiles.attachments(sent.data);
    if (!attachment) throw new Error('no attachment');
    expect(isDryRunFile(attachment.url)).toBe(true);
    const opened = await loadFile(chat, sent.data, attachment);
    expect(opened.success && (await opened.data.text())).toBe('a photo');
    expect(fetched).not.toHaveBeenCalled();
    expect(signEvent).not.toHaveBeenCalled();
  });
});
