import { type Chat, createChat, textMessage } from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type TestAccount, testAccount } from './testAccount';
import { marmotTransport } from './transport';
import { takeTurns } from './turns';

const SLOW = 10_000;
const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('takeTurns', () => {
  /** A group that writes down what it does; `read` ends what comes in */
  const fake = () => {
    const log: string[] = [];
    let read = (): void => undefined;
    const reading = new Promise<void>((resolve) => {
      read = resolve;
    });
    const group = {
      convergenceStatus: 'Settled',
      state: { unappliedProposals: {} as Record<string, unknown> },
      async *ingest() {
        log.push('reads');
        await reading;
        log.push('has read');
        yield 'result';
      },
      submitIntent: async ({ kind }: { kind: string }) => {
        log.push(kind);
        if (kind === 'fails') throw new Error('No');
        if (kind === 'applicationMessage' && Object.keys(group.state.unappliedProposals).length > 0)
          throw new Error('Unapplied proposals');
        return [];
      },
    };
    takeTurns(group as never);
    const drain = async () => {
      for await (const _ of group.ingest()) await later(1);
      log.push('done');
    };
    return { group, log, drain, read: () => read() };
  };

  it('changes the group only between two things that come in; messages don’t wait', async () => {
    const { group, log, drain, read } = fake();
    const first = drain();
    await later(1);
    const change = group.submitIntent({ kind: 'commit' });
    const next = drain();
    await group.submitIntent({ kind: 'applicationMessage' });
    expect(log).toEqual(['reads', 'applicationMessage']);
    read();
    await Promise.all([first, change, next]);
    const commit = log.indexOf('commit');
    expect(commit).toBeGreaterThan(log.indexOf('has read'));
    expect(log[commit - 1]).not.toBe('reads');
  });

  it('sends a message again that somebody’s leaving held up, once that is applied', async () => {
    const { group, log } = fake();
    group.state = { unappliedProposals: { left: {} } };
    const message = group.submitIntent({ kind: 'applicationMessage' });
    await later(1);
    expect(log).toEqual(['applicationMessage']);
    group.state = { unappliedProposals: {} };
    await message;
    expect(log).toEqual(['applicationMessage', 'applicationMessage']);
  });

  it('goes on after a change that failed', async () => {
    const { group, log, drain, read } = fake();
    read();
    await expect(group.submitIntent({ kind: 'fails' })).rejects.toThrow('No');
    await drain();
    expect(log).toContain('done');
  });

  it('waits for the group to settle while what comes in goes on', async () => {
    const { group, log, drain, read } = fake();
    group.convergenceStatus = 'Syncing';
    const change = group.submitIntent({ kind: 'commit' });
    read();
    await drain();
    expect(log).toEqual(['reads', 'has read', 'done']);
    group.convergenceStatus = 'Settled';
    await change;
    expect(log.at(-1)).toBe('commit');
  });
});

describe('two admins whose apps take the same device out (#949)', () => {
  let relay: SignedEvent[] = [];
  beforeAll(() => {
    relay = installTestRelay();
  });
  afterAll(() => vi.restoreAllMocks());
  const start = (who: TestAccount): Promise<Chat> =>
    createChat({ signer: who.signer, transports: [marmotTransport()] });
  const has = (chat: Chat, id: string, text: string) =>
    vi.waitFor(() => expect(chat.messages(id).map((m) => m.content)).toContain(text), SLOW);

  /** Bob writes `ms` after his phone left, while both apps change the group */
  const writeWhileLeaving = async (ms: number) => {
    const [alice, bob] = [testAccount(), testAccount()];
    const [a, b, phone] = [await start(alice), await start(bob), await start(bob)];
    const published = () =>
      relay.filter((e) => e.kind === 30443 && [alice.pubkey, bob.pubkey].includes(e.pubkey));
    await vi.waitFor(() => expect(published()).toHaveLength(3), SLOW);
    const { id } = unwrap(await a.create('marmot', { members: [bob.pubkey] }));
    for (const chat of [b, phone]) {
      await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), SLOW);
      unwrap(await chat.accept(id));
    }
    await phone.forget();
    unwrap(await a.send(id, textMessage('Still there?')));
    await later(ms);
    unwrap(await b.send(id, textMessage('Yes')));
    await has(a, id, 'Yes');
    unwrap(await a.send(id, textMessage('Good')));
    await has(b, id, 'Good');
  };

  it('still read each other', async () => {
    // The apps wait a random time, so that not all change it; here none does
    const random = Math.random;
    vi.spyOn(Math, 'random').mockImplementation(() =>
      new Error().stack?.includes('deviceLinks') ? 0.0025 : random()
    );
    for (const ms of [15, 25, 35, 45, 55, 65, 75, 85]) await writeWhileLeaving(ms);
  }, 90_000);
});
