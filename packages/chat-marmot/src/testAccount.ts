/** Test helper: an account with its own storage for Marmot */

import { testAccount as account } from '@stufftr/test-fixtures/account';
import { memoryStorage } from './storage';

export const testAccount = (...key: Parameters<typeof account>) => ({
  ...account(...key),
  storage: memoryStorage(),
});
export type TestAccount = ReturnType<typeof testAccount>;
