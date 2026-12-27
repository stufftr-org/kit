import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { registerKindPublisher } from '@stufftr/plugins/kindPublishers';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { afterEach, describe, expect, it, vi } from 'vitest';

const published = vi.fn(async () => ({ events: [], afterPublishErrors: [] }));
const signedIn = vi.fn(async () => 'a'.repeat(64));
vi.mock('./publish', async (actual) => ({
  ...(await actual<typeof import('./publish')>()),
  signedInPubkey: () => signedIn(),
  publishWithHooks: () => published(),
}));

const { publishPost } = await import('./postPublish');

const post = loadEnvelope(JSON.parse(JSON.stringify(reviewManifest))).post as NostrPostManifest;
const values = { venue: [`30818:${'b'.repeat(64)}:the-garage`], rating: 4 };

describe('the kind publishers’ checks in publishPost (Q23 on #698)', () => {
  let remove: () => void = () => undefined;
  afterEach(() => {
    remove();
    published.mockClear();
  });

  it('refuses before any hook when a check refuses, and says whether it edits', async () => {
    const check = vi.fn((_event: unknown, _context: unknown) => ({ refused: 'Taken.' }));
    remove = registerKindPublisher({ id: 't', kinds: [30078], check });
    expect(await publishPost({ post, values })).toEqual({
      refused: { errors: {}, message: 'Taken.' },
    });
    expect(published).not.toHaveBeenCalled();
    expect(check.mock.calls[0]?.[1]).toMatchObject({ editing: false, values });
  });

  it('publishes with a warning when a check can’t tell and nobody is asked', async () => {
    remove = registerKindPublisher({
      id: 't',
      kinds: [30078],
      check: () => ({ unknown: 'No answer.' }),
    });
    expect(await publishPost({ post, values })).toMatchObject({ warnings: ['No answer.'] });
    expect(published).toHaveBeenCalledTimes(1);
  });

  it('asks confirmUnchecked, and doesn’t publish when the author says no', async () => {
    remove = registerKindPublisher({
      id: 't',
      kinds: [30078],
      check: () => ({ unknown: 'No answer.' }),
    });
    const no = vi.fn(async () => false);
    expect(await publishPost({ post, values, confirmUnchecked: no })).toEqual({
      refused: { errors: {}, message: 'No answer.' },
    });
    expect(no).toHaveBeenCalledWith(['No answer.']);
    expect(published).not.toHaveBeenCalled();
    const outcome = await publishPost({ post, values, confirmUnchecked: async () => true });
    expect(outcome).not.toHaveProperty('warnings');
    expect(published).toHaveBeenCalledTimes(1);
  });
});

describe('asking about posts that may be the same one (#956)', () => {
  let remove: () => void = () => undefined;
  afterEach(() => {
    remove();
    published.mockClear();
  });
  const asking = { ...post, askIfSimilar: true };
  const registered = () => {
    const similar = vi.fn(() => 'Maybe there: “X”.');
    remove = registerKindPublisher({ id: 't', kinds: [30078], similar });
    return similar;
  };

  it('publishes only when the author says so', async () => {
    registered();
    const no = vi.fn(async () => false);
    expect(await publishPost({ post: asking, values, confirmSimilar: no })).toEqual({
      refused: { errors: {}, message: 'Maybe there: “X”.' },
    });
    expect(no).toHaveBeenCalledWith(['Maybe there: “X”.']);
    expect(published).not.toHaveBeenCalled();
    await publishPost({ post: asking, values, confirmSimilar: async () => true });
    expect(published).toHaveBeenCalledTimes(1);
  });

  it('searches only for a new post, of a type that asks, with someone to ask', async () => {
    const similar = registered();
    const confirmSimilar = async () => false;
    await publishPost({ post, values, confirmSimilar });
    await publishPost({ post: asking, values });
    await publishPost({ post: asking, values, editing: true, confirmSimilar });
    expect(similar).not.toHaveBeenCalled();
    expect(published).toHaveBeenCalledTimes(3);
  });
});

describe('publishPost with an empty required field (#691, round 7)', () => {
  it('says it’s required, by its label, before a signer is asked', async () => {
    signedIn.mockClear();
    const required = post.fields.find((field) => field.required);
    if (!required) throw new Error('no required field');
    const outcome = await publishPost({ post, values: { ...values, [required.id]: null } });
    expect(outcome).toMatchObject({
      refused: { errors: { [required.id]: expect.stringMatching(/ is required$/) } },
    });
    expect(signedIn).not.toHaveBeenCalled();
    expect(published).not.toHaveBeenCalled();
  });
});
