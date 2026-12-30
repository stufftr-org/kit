import { describe, expect, it, vi } from 'vitest';
import { ann, ben, me, town } from './fixtures/town';
import { deletion, reaction, textMessage } from './messages';
import { notifyMessages } from './notifications';
import { now } from './rumor';
import { inThread, joinedThreads } from './threads';
import { timeline } from './timeline';

type Town = Awaited<ReturnType<typeof town>>;

const summary = async ({ chat, channels }: Town) => {
  const found = (await chat.list()).find((s) => s.conversation.id === channels.general.id);
  if (!found) throw new Error('No channel');
  return found;
};
const threadsOf = async (t: Town) =>
  (await summary(t)).threads.map((x) => [x.root.text, x.replies, x.unread]);

describe('a thread', () => {
  it('shows its replies in the thread, and counts them in the channel', async () => {
    const { chat, channels, says, replies, arrives } = await town();
    const root = says(ann, 'Lunch?');
    replies(ben, root, 'Yes');
    const gone = replies(ben, root, 'Oops');
    arrives(ben, deletion(gone));
    says(ben, 'Hi');
    const all = chat.messages(channels.general.id);
    expect(timeline(all, me).map((e) => [e.text, e.replies])).toEqual([
      ['Lunch?', 1],
      ['Hi', 0],
    ]);
    const thread = timeline(all, me, { thread: root.id });
    expect(thread.map((e) => e.text)).toEqual(['Lunch?', 'Yes', '']);
    expect(timeline(all, me, { all: true })).toHaveLength(4);
  });

  it('takes what is written in it as NIP-22 replies, but reactions as they are', async () => {
    const { chat, channels, sent, says, replies } = await town();
    const root = says(ann, 'Lunch?');
    const yes = replies(ben, root, 'Yes');
    const thread = inThread(chat, root);
    const { id } = channels.general;
    await thread.send(id, textMessage('Where?', { replyTo: yes }));
    await thread.send(id, textMessage('Me too'));
    await thread.send(id, reaction(yes, '👍'));
    expect(sent.map((r) => r.kind)).toEqual([1111, 1111, 7]);
    expect(sent[0]?.tags.slice(0, 6)).toEqual([
      ['E', root.id, '', ann],
      ['K', '9'],
      ['P', ann],
      ['e', yes.id, '', ben],
      ['k', '1111'],
      ['p', ben],
    ]);
    expect(sent[0]?.tags.some(([name]) => name === 'q')).toBe(false);
    expect(sent[1]?.tags[3]).toEqual(['e', root.id, '', ann]);
  });
});

describe('joined threads', () => {
  it("are those the user started or wrote in, not others'", async () => {
    const t = await town();
    const { says, replies } = t;
    replies(ann, says(ann, 'Not mine'), 'a');
    replies(ann, says(me, 'Mine'), 'b');
    says(me, 'Nobody answered');
    const other = says(ann, 'Wrote in');
    replies(me, other, 'c');
    replies(ben, other, 'd');
    expect(await threadsOf(t)).toEqual([
      ['Wrote in', 2, 1],
      ['Mine', 1, 1],
    ]);
  });

  it('can be joined and left without a message; writing joins again, others do not', async () => {
    const t = await town();
    const { chat, channels, says, replies } = t;
    const root = says(ann, 'Lunch?');
    const configure = (joined: boolean, at: number) =>
      chat.configure(channels.general.id, { threads: { [root.id]: { joined, at } } });
    await configure(true, now() - 200);
    expect(await threadsOf(t)).toEqual([['Lunch?', 0, 0]]);
    replies(me, root, 'Yes');
    await configure(false, now() - 90);
    expect(await threadsOf(t)).toEqual([]);
    replies(ben, root, 'Hello?');
    expect(await threadsOf(t)).toEqual([]);
    await inThread(chat, root).send(channels.general.id, textMessage('Back'));
    expect(await threadsOf(t)).toEqual([['Lunch?', 3, 0]]);
  });

  it('remember what was read each on its own', async () => {
    const t = await town();
    const { chat, channels, says, replies } = t;
    const { id } = channels.general;
    const [one, two] = [says(me, 'One'), says(me, 'Two')];
    replies(ann, one, 'a');
    replies(ann, two, 'b');
    says(ann, 'In the channel');
    await chat.markRead(id);
    expect((await summary(t)).unread).toBe(0);
    expect(await threadsOf(t)).toEqual([
      ['Two', 1, 1],
      ['One', 1, 1],
    ]);
    await chat.markRead(id, one.id);
    expect(await threadsOf(t)).toEqual([
      ['Two', 1, 1],
      ['One', 1, 0],
    ]);
    // Joining or leaving keeps it
    await chat.configure(id, { threads: { [one.id]: { joined: true, at: now() } } });
    expect((await threadsOf(t))[1]).toEqual(['One', 1, 0]);
  });

  it("aren't those whose first message isn't here", async () => {
    const { chat, channels, replies } = await town();
    const missing = {
      id: 'f'.repeat(64),
      pubkey: ann,
      kind: 9,
      content: '',
      tags: [],
      created_at: 1,
    };
    replies(me, missing, 'Yes');
    expect(joinedThreads(chat.messages(channels.general.id), me)).toEqual([]);
  });
});

describe('notifications', () => {
  it('come for threads the user is in only', async () => {
    const { chat, says, replies } = await town();
    const [mine, other] = [says(me, 'Mine'), says(ann, 'Other')];
    const notify = vi.fn();
    const stop = notifyMessages([chat], notify);
    replies(ann, other, 'no');
    replies(ann, mine, 'yes');
    await expect.poll(() => notify.mock.calls.length).toBe(1);
    expect(notify.mock.calls[0]?.[0].message.content).toBe('yes');
    stop();
  });

  it('skip what another device has read or answered (#629)', async () => {
    const { chat, says, replies, channels } = await town();
    const root = says(me, 'Mine');
    const told: string[] = [];
    const stop = notifyMessages([chat], ({ message }) => told.push(message?.content ?? ''));
    const { id } = channels.general;
    await chat.configure(id, {
      readAt: now() + 60,
      threads: { [root.id]: { readAt: now() + 60 } },
    });
    says(ann, 'Read in the channel');
    replies(ann, root, 'Read in the thread');
    says(ann, 'Another channel', channels.music);
    await expect.poll(() => told).toEqual(['Another channel']);
    stop();
  });

  it("don't come from a community muted as a whole", async () => {
    const { chat, says, channels } = await town();
    const notify = vi.fn();
    const stop = notifyMessages([chat], notify);
    await chat.configure('community:town:town', { muted: true });
    says(ann, 'Quiet', channels.music);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await chat.configure('community:town:town', { muted: false });
    says(ann, 'Loud', channels.music);
    await expect.poll(() => notify.mock.calls.length).toBeGreaterThan(0);
    expect(notify.mock.calls.map(([n]) => n.message.content)).toEqual(['Loud']);
    stop();
  });
});

describe('notifications of threads', () => {
  it('come from those the user is in, not from muted ones', async () => {
    const t = await town();
    const root = t.says(me, 'Lunch?');
    t.replies(ann, root, 'Yes');
    const told: string[] = [];
    const stop = notifyMessages([t.chat], ({ message }) => told.push(message?.content ?? ''));
    t.replies(ann, root, 'At noon');
    await expect.poll(() => told).toEqual(['At noon']);
    await t.chat.configure(t.channels.general.id, { threads: { [root.id]: { muted: true } } });
    t.replies(ann, root, 'Or later');
    t.says(ann, 'In the channel');
    await expect.poll(() => told).toEqual(['At noon', 'In the channel']);
    stop();
  });
});
