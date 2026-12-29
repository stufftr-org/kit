/** What a change of a community returns */

import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';

export const NOT_ALLOWED = "You aren't allowed to do this anymore";

export const attempt = <T>(run: () => Promise<T>): Promise<Result<T>> =>
  run().then(ok, (error: unknown) => fail(asError(error)));
