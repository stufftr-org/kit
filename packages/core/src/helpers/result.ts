/**
 * @stufftr/core/helpers - Results of operations that may fail
 */

/**
 * Result type for operations that may fail.
 * Following functional programming patterns for error handling.
 */
export type Result<T, E = Error> = { success: true; data: T } | { success: false; error: E };
