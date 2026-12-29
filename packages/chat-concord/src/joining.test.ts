import { ConcordClient } from '@applesauce/concord/client';
import { testAccount, unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { open, stopAll, town, WAIT } from './fixtures/town';

const { joinByBundle } = ConcordClient.prototype;

describe('joining a community', () => {
  beforeEach(() => void installTestRelay());
  afterEach(() => {
    vi.restoreAllMocks();
    stopAll();
  });

  it('opens it before the client has read everything', async () => {
    const t = await town(1);
    const reader = await open(testAccount());
    // As in a large community, but it never gets to the end
    vi.spyOn(ConcordClient.prototype, 'joinByBundle').mockImplementation(async function (
      this: ConcordClient,
      bundle
    ) {
      await joinByBundle.call(this, bundle);
      return new Promise(() => {});
    });
    expect(unwrap(await reader.chat.open('concord', t.url)).id).toBe(t.channel);
    await vi.waitFor(() => expect(t.texts(reader.chat)).toEqual(['Hello from 0']), WAIT);
  });

  it('announces it once more when that failed after it was open', async () => {
    const t = await town(0);
    const reader = await open(testAccount());
    const join = vi
      .spyOn(ConcordClient.prototype, 'joinByBundle')
      .mockImplementationOnce(async function (this: ConcordClient, bundle) {
        await joinByBundle.call(this, bundle);
        await new Promise((resolve) => setTimeout(resolve, 200));
        throw new Error('No relay took it');
      });
    expect((await reader.chat.open('concord', t.url)).success).toBe(true);
    await vi.waitFor(() => expect(join).toHaveBeenCalledTimes(2), WAIT);
  });

  it('says so when it failed before anything was there', async () => {
    const t = await town(0);
    const reader = await open(testAccount());
    vi.spyOn(ConcordClient.prototype, 'joinByBundle').mockRejectedValue(new Error('No'));
    const joined = await reader.chat.open('concord', t.url);
    expect(joined).toMatchObject({ success: false });
  });
});
