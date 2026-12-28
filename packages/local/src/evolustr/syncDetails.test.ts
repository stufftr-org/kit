import { describe, expect, it } from 'vitest';
import { storageCode } from './syncDetails';

describe('storageCode (#1012)', () => {
  it('is the same for one storage, another for the next, and does not hold the id', async () => {
    const code = await storageCode('owner-a');
    expect(code).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(await storageCode('owner-a')).toBe(code);
    expect(await storageCode('owner-b')).not.toBe(code);
  });
});
