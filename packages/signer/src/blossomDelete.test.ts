import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { canAskToDelete, deleteFile } from './blossomDelete';
import { setDryRun } from './dryRun';

const hash = 'a'.repeat(64);
const url = `https://Files.example/${hash}.jpg`;
const file = `https://files.example/${hash}`;
const signed: { kind: number; tags: string[][] }[] = [];
const asked: string[] = [];
/** The server's answers, by method; undefined: no connection */
let answers: Record<string, Response | undefined> = {};

beforeEach(() => {
  asked.length = 0;
  signed.length = 0;
  vi.stubGlobal('fetch', async (to: string, init: RequestInit) => {
    asked.push(`${init.method} ${to}`);
    const answer = answers[init.method ?? 'GET'];
    if (!answer) throw new TypeError('Failed to fetch');
    return answer;
  });
  vi.stubGlobal('window', {
    dispatchEvent: () => true,
    nostr: {
      getPublicKey: async () => 'pk',
      signEvent: async (event: { kind: number; tags: string[][] }) => {
        signed.push(event);
        return { ...event, id: 'id', sig: 'sig' };
      },
    },
  });
});
afterEach(() => {
  setDryRun(false);
  vi.unstubAllGlobals();
});

const status = (code: number, headers: Record<string, string> = {}) =>
  new Response(null, { status: code, headers });

it('asks the file’s server, signed for this file and server only (#790)', async () => {
  answers = { DELETE: status(200), HEAD: status(404) };
  expect(await deleteFile(url)).toEqual({ state: 'deleted' });
  expect(asked).toEqual([`DELETE ${file}`, `HEAD ${file}`]);
  expect(signed[0]?.kind).toBe(24242);
  expect(signed[0]?.tags).toEqual(
    expect.arrayContaining([
      ['t', 'delete'],
      ['x', hash],
      ['server', 'files.example'],
    ])
  );
});

it('says what really happened', async () => {
  answers = { DELETE: status(204), HEAD: status(200) };
  expect(await deleteFile(url)).toEqual({ state: 'kept' });
  answers = { DELETE: status(403, { 'X-Reason': 'Not yours' }), HEAD: status(200) };
  expect(await deleteFile(url)).toEqual({ state: 'refused', reason: 'Not yours' });
  // 404: gone already, or not this user's to delete
  answers = { DELETE: status(404), HEAD: status(404) };
  expect(await deleteFile(url)).toEqual({ state: 'deleted' });
  answers = { DELETE: status(404), HEAD: status(200) };
  expect(await deleteFile(url)).toEqual({ state: 'refused', reason: 'HTTP 404' });
  answers = {};
  expect(await deleteFile(url)).toEqual({ state: 'refused', reason: 'No answer' });
});

it('asks nothing in test mode, nor servers that aren’t public Blossom ones', async () => {
  setDryRun(true);
  expect((await deleteFile(url)).state).toBe('refused');
  setDryRun(false);
  for (const other of [
    'https://files.example/photo.jpg',
    `https://image.nostr.build/${hash}.jpg`,
    `https://files.example/album/${hash}.jpg`,
    `http://files.example/${hash}`,
    `https://192.168.1.2/${hash}`,
  ]) {
    expect(canAskToDelete(other)).toBe(false);
    expect((await deleteFile(other)).state).toBe('refused');
  }
  expect(asked).toEqual([]);
  expect(signed).toEqual([]);
});
