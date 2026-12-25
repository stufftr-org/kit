import type { Conversation, Rumor } from '@stufftr/chat';
import { describe, expect, it } from 'vitest';
import { concordFiles } from './files';
import { fromConcord } from './messages';

const channel: Conversation = {
  id: 'concord:a:b',
  transport: 'concord',
  target: 'a:b',
  members: [],
};
const file = (text: string) => ({
  data: new TextEncoder().encode(text),
  name: 'bread.png',
  type: 'image/png',
  dim: '40x30',
});
const rumor = (content: string, tags: string[][]): Rumor => ({
  id: '1'.repeat(64),
  pubkey: 'a'.repeat(64),
  created_at: 1,
  kind: 9,
  content,
  tags,
});

describe('concordFiles', () => {
  it('opens each file of a message by its bytes, and nothing that was changed', async () => {
    const rye = await concordFiles.prepare(channel, file('rye'));
    const wheat = await concordFiles.prepare(channel, file('wheat'));
    const drafts = [rye.toMessage('https://a.example/1'), wheat.toMessage('https://a.example/2')];
    const message = rumor(
      '',
      drafts.flatMap((d) => d.tags ?? [])
    );
    expect(concordFiles.attachments(message)).toEqual([
      { url: 'https://a.example/1', type: 'image/png', dim: '40x30' },
      { url: 'https://a.example/2', type: 'image/png', dim: '40x30' },
    ]);
    const open = async (data: Uint8Array) =>
      new TextDecoder().decode(await concordFiles.open(channel, message, data));
    expect(new TextDecoder().decode(rye.data)).not.toContain('rye');
    expect(await open(wheat.data)).toBe('wheat');
    expect(await open(rye.data)).toBe('rye');
    await expect(open(rye.data.map((byte, at) => (at === 0 ? byte ^ 1 : byte)))).rejects.toThrow();
  });

  it("shows the text without the file's address, but keeps other links", async () => {
    const url = 'https://a.example/1';
    const { tags = [] } = (await concordFiles.prepare(channel, file('rye'))).toMessage(url);
    const shown = (content: string, of: string[][]) => fromConcord(rumor(content, of)).content;
    expect(shown(`Look\nhttps://b.example/\n${url}`, tags)).toBe('Look\nhttps://b.example/');
    // Not encrypted: it isn't offered as a file, so its address stays
    expect(shown(url, [['imeta', `url ${url}`, 'm image/png']])).toBe(url);
  });
});
