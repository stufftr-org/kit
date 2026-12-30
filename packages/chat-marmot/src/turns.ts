/**
 * What comes in and the user's own changes of a group take turns (#949). marmot-ts 0.10 looks at the
 * group twice while it reads somebody's change (`engine/ingest.js`): with an own change in between
 * it compares two versions, rejects theirs for good, and the group splits in two whose messages
 * the others can't read. TODO: remove when marmot-ts keeps to one version there.
 */

import type { MarmotGroup } from '@internet-privacy/marmot-ts';

/** How long an own change waits for the group to settle before marmot-ts queues it itself (ms) */
const SETTLE_MS = 10_000;
const CHECK_MS = 50;

const waitUntil = async (isReady: () => boolean): Promise<void> => {
  const until = Date.now() + SETTLE_MS;
  while (!isReady() && Date.now() < until)
    await new Promise((resolve) => setTimeout(resolve, CHECK_MS));
};

const hasProposals = (group: MarmotGroup): boolean =>
  Object.keys(group.state.unappliedProposals).length > 0;

/**
 * Messages don't need a turn: marmot-ts makes one again when the group changed meanwhile. While
 * somebody's leaving waits for an admin's app MLS lets nobody write: sent again after that
 */
export function takeTurns(group: MarmotGroup): void {
  let last: Promise<void> = Promise.resolve();
  /** Waits for its turn; returns the function that ends it */
  const turn = async (): Promise<() => void> => {
    const before = last;
    let end = (): void => undefined;
    last = new Promise((resolve) => {
      end = resolve;
    });
    await before;
    return end;
  };

  const ingest = group.ingest.bind(group);
  group.ingest = async function* inTurn(...args) {
    const end = await turn();
    try {
      yield* ingest(...args);
    } finally {
      end();
    }
  };

  const submitIntent = group.submitIntent.bind(group);
  group.submitIntent = async (intent) => {
    if (intent.kind === 'applicationMessage')
      return submitIntent(intent).catch(async (error: unknown) => {
        // Refused before anything was encrypted or sent
        if (!hasProposals(group)) throw error;
        await waitUntil(() => !hasProposals(group));
        return submitIntent(intent);
      });
    // What comes in is what settles it: it can't wait for this change then
    await waitUntil(() => group.convergenceStatus === 'Settled');
    const end = await turn();
    // Something came in meanwhile: queued by marmot-ts, the turn would hold up what it waits for
    if (group.convergenceStatus !== 'Settled') end();
    return submitIntent(intent).finally(end);
  };
}
