import type { ConcordCommunity } from '@applesauce/concord/client';
import { expect, it, vi } from 'vitest';
import { foundedHere } from './founding';
import { memoryStorage } from './storage';

const community = (id: string) => {
  const activateRolesV2 = vi.fn(async () => undefined);
  const authoritative$ = {
    subscribe: (next: (is: boolean) => void) => {
      next(true);
      return { unsubscribe: () => undefined };
    },
  };
  const fake = { communityId: id, authoritative$, admin: { activateRolesV2 } };
  return { activateRolesV2, it: fake as unknown as ConcordCommunity };
};

it('switches what was founded here, again after a start if it failed, and nothing else', async () => {
  const storage = memoryStorage();
  const [mine, other] = [community('mine'), community('other')];
  const founded = await foundedHere(storage);
  await founded.add('mine');
  mine.activateRolesV2.mockRejectedValueOnce(new Error('No relay'));
  await founded.finish(mine.it);
  expect(mine.activateRolesV2).toHaveBeenCalledTimes(1);

  const later = await foundedHere(storage);
  await Promise.all([later.finish(mine.it), later.finish(mine.it), later.finish(other.it)]);
  expect(mine.activateRolesV2).toHaveBeenCalledTimes(2);
  expect(other.activateRolesV2).not.toHaveBeenCalled();
  await (await foundedHere(storage)).finish(mine.it);
  expect(mine.activateRolesV2).toHaveBeenCalledTimes(2);
});
