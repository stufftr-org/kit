// @vitest-environment happy-dom
import { deferredFile } from '@stufftr/plugin-media/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chat } from '../chat';
import type { ChatSettings } from '../settings';
import { addDraftFiles, loadDraftFiles, removeDraftFiles } from './draftFiles';
import { keptDraftFile } from './waitingFiles';

const kept = vi.hoisted(() => new Map<string, File>());
vi.mock('./waitingFiles', () => ({
  keepDraftFile: async ({ pubkey, draft, file }: { pubkey: string; draft: string; file: File }) =>
    kept.set(`${pubkey} ${draft}`, file),
  keptDraftFile: async (pubkey: string, key: string) => kept.get(`${pubkey} ${key}`),
  removeDraftFile: async (pubkey: string, key: string) => kept.delete(`${pubkey} ${key}`),
}));

function fakeChat(pubkey: string) {
  const all: Record<string, ChatSettings> = {};
  const chat = {
    pubkey,
    settings: async (id: string) => all[id] ?? {},
    configure: async (id: string, change: ChatSettings) => {
      all[id] = { ...all[id], ...change };
    },
  } as unknown as Chat;
  return { chat, all };
}

const note = (name: string) => new File([name], name, { type: 'text/plain' });

beforeEach(() => kept.clear());

describe("a draft's files", () => {
  it('stay with their chat, beside its text', async () => {
    const { chat, all } = fakeChat('me');
    all.x = { draft: 'look' };
    await Promise.all([
      addDraftFiles(chat, 'x', [note('a.txt')]),
      addDraftFiles(chat, 'x', [note('b.txt')]),
    ]);
    expect(all.x?.draft).toBe('look');
    expect(all.x?.draftFiles?.map((file) => file.name)).toEqual(['a.txt', 'b.txt']);
    expect(all.y).toBeUndefined();
    const [first] = await loadDraftFiles(chat, all.x?.draftFiles ?? []);
    expect(deferredFile(first?.url ?? '')?.name).toBe('a.txt');
  });

  it('are named without their file on another device', async () => {
    const { chat, all } = fakeChat('me');
    await addDraftFiles(chat, 'x', [note('a.txt')]);
    kept.clear();
    const other = { ...fakeChat('me').chat, pubkey: 'me elsewhere' } as Chat;
    const [file] = await loadDraftFiles(other, all.x?.draftFiles ?? []);
    expect(file).toMatchObject({ name: 'a.txt' });
    expect(file?.url).toBeUndefined();
  });

  it('are gone once removed or sent', async () => {
    const { chat, all } = fakeChat('me');
    await addDraftFiles(chat, 'x', [note('a.txt')]);
    const key = all.x?.draftFiles?.[0]?.key ?? '';
    await removeDraftFiles(chat, 'x', [key]);
    expect(all.x?.draftFiles).toEqual([]);
    expect(await keptDraftFile('me', key)).toBeUndefined();
  });
});
