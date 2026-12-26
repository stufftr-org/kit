/**
 * @stufftr/core/helpers - Results of operations that may fail
 */

/**
 * Result type for operations that may fail.
 * Following functional programming patterns for error handling.
 */
export type Result<T, E = Error> = { success: true; data: T } | { success: false; error: E };

/** What was thrown, as an `Error` (a thrown string or value wrapped) */
export const asError = (error: unknown): Error =>
  error instanceof Error
    ? error
    : new Error(String((error as { message?: unknown } | undefined)?.message ?? error));

/** A success */
export const ok = <T>(data: T): Result<T, never> => ({ success: true, data });

/** A failure: an `Error`, else a message or anything thrown, wrapped (`asError`) */
export const fail = (error: unknown): Result<never> => ({ success: false, error: asError(error) });
