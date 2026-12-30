import { type Chat, createChat, memoryChatStore, type TabState, textMessage } from '@stufftr/chat';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { oneTab } from './oneTab';
import { memoryStorage } from './storage';
import { testAccount } from './testAccount';
import { marmotTransport } from './transport';

const SLOW = { timeout: 15_000, interval: 20 };

/** The browser's locks as far as `oneTab` uses them: one exclusive lock for each name */
function fakeLocks() {
  type Run = (lock: { name: string } | null) => Promise<unknown>;
  interface Entry {
    name: string;
    run: Run;
    resolve: (value: unknown) => void;
    reject: (error: unknown) => void;
  }
  const held = new Map<string, Entry>();
  const queue: Entry[] = [];
  const aborted = () => new DOMException('Aborted', 'AbortError');
  const grant = (entry: Entry): void => {
    held.set(entry.name, entry);
    const over = () => {
      if (held.get(entry.name) !== entry) return;
      held.delete(entry.name);
      const next = queue.findIndex((e) => e.name === entry.name);
      const [waiting] = next < 0 ? [] : queue.splice(next, 1);
      if (waiting) grant(waiting);
    };
    entry.run({ name: entry.name }).then(
      (value) => {
        entry.resolve(value);
        over();
      },
      (error) => {
        entry.reject(error);
        over();
      }
    );
  };
  return {
    query: async () => ({ held: [...held.keys()].map((name) => ({ name })), pending: [] }),
    request: (name: string, { ifAvailable, steal, signal }: LockOptions, run: Run) =>
      new Promise((resolve, reject) => {
        const entry = { name, run, resolve, reject };
        const holder = held.get(name);
        if (steal && holder) {
          held.delete(name);
          holder.reject(aborted());
        }
        if (!held.has(name)) return grant(entry);
        if (ifAvailable) {
          run(null).then(resolve, reject);
          return;
        }
        queue.push(entry);
        signal?.addEventListener('abort', () => {
          const at = queue.indexOf(entry);
          if (at < 0) return;
          queue.splice(at, 1);
          reject(aborted());
        });
      }),
  };
}

describe('oneTab', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { locks: fakeLocks() });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** A tab, and what it did */
  const openTab = (name: string, log: string[], start = async (): Promise<void> => undefined) => {
    let state: TabState = { state: 'starting' };
    const turn = oneTab('chats', {
      start: async () => {
        log.push(`${name} starts`);
        await start();
      },
      stop: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        log.push(`${name} stopped`);
      },
      show: (now) => {
        state = now;
      },
    });
    return {
      ...turn,
      is: (wanted: TabState['state']) =>
        vi.waitFor(() => expect(state.state).toBe(wanted), { timeout: 5_000 }),
      state: () => state,
    };
  };

  it('starts in the tab that takes over once the other one stopped, before one that waits', async () => {
    const log: string[] = [];
    const first = openTab('first', log);
    await first.is('here');
    const waiting = openTab('waiting', log);
    await waiting.is('elsewhere');
    const third = openTab('third', log);
    await third.is('elsewhere');
    third.takeOver();
    await third.is('here');
    await first.is('elsewhere');
    expect(log).toEqual(['first starts', 'first stopped', 'third starts']);
    expect(waiting.state()).toEqual({ state: 'elsewhere' });

    first.takeOver();
    await first.is('here');
    await third.is('elsewhere');
    // The tab in use closes: the one that waited longest goes on
    first.end();
    await waiting.is('here');
    expect(log.slice(3)).toEqual(['third stopped', 'first starts', 'waiting starts']);
    for (const tab of [waiting, third]) tab.end();
  });

  it("says why it couldn't start, and tries again", async () => {
    const log: string[] = [];
    let isBroken = true;
    const tab = openTab('tab', log, async () => {
      if (isBroken) throw new Error('No room left');
    });
    await tab.is('failed');
    expect(tab.state()).toEqual({ state: 'failed', reason: 'No room left' });
    isBroken = false;
    tab.takeOver();
    await tab.is('here');
    tab.end();
  });

  it('ends without starting while it waits', async () => {
    const log: string[] = [];
    const first = openTab('first', log);
    await first.is('here');
    const second = openTab('second', log);
    await second.is('elsewhere');
    second.end();
    first.end();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(log).toEqual(['first starts']);
  });

  it('moves Marmot chats between two tabs, with the messages the other one received', async () => {
    const relay = installTestRelay();
    const [alice, bob] = [testAccount(), testAccount()];
    const a = await createChat({ signer: alice.signer, transports: [marmotTransport()] });
    const storage = memoryStorage();
    const store = memoryChatStore();
    const tab = (): Promise<Chat> =>
      createChat({
        signer: bob.signer,
        knows: async () => true,
        store,
        transports: [marmotTransport({ storage: () => storage, exclusive: oneTab })],
      });
    const texts = (chat: Chat, id: string) => chat.messages(id).map((m) => m.content);
    const first = await tab();
    await vi.waitFor(() => expect(relay.filter((e) => e.kind === 30443)).toHaveLength(2), SLOW);
    const second = await tab();
    await vi.waitFor(() => expect(second.tab('marmot')?.state().state).toBe('elsewhere'), SLOW);

    const { id } = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    await vi.waitFor(() => expect(first.conversation(id)).toBeDefined(), SLOW);
    unwrap(await a.send(id, textMessage('To the first tab')));
    await vi.waitFor(() => expect(texts(first, id)).toEqual(['To the first tab']), SLOW);
    expect((await second.create('marmot', { members: [alice.pubkey] })).success).toBe(false);

    // What is being sent goes out first
    const sending = first.send(id, textMessage('From the first tab'));
    second.tab('marmot')?.takeOver();
    unwrap(await sending);
    await vi.waitFor(() => expect(second.tab('marmot')?.state().state).toBe('here'), SLOW);
    expect(first.tab('marmot')?.state().state).toBe('elsewhere');
    expect(texts(second, id).sort()).toEqual(['From the first tab', 'To the first tab']);
    unwrap(await second.send(id, textMessage('From the second tab')));
    await vi.waitFor(() => expect(texts(a, id)).toHaveLength(3), SLOW);
    expect((await first.send(id, textMessage('No'))).success).toBe(false);

    first.tab('marmot')?.takeOver();
    // Still starting: it waits
    await vi.waitFor(() => expect(first.tab('marmot')?.state().state).toBe('starting'));
    unwrap(await first.send(id, textMessage('Back')));
    expect(texts(first, id)).toContain('From the second tab');
    await vi.waitFor(() => expect(texts(a, id)).toContain('Back'), SLOW);
    unwrap(await a.send(id, textMessage('Good')));
    await vi.waitFor(() => expect(texts(first, id)).toContain('Good'), SLOW);
    for (const chat of [a, first, second]) chat.stop();
  }, 60_000);
});
