/** A failed action its own post already shows (#705): the page doesn't say it a second time */

const told = new WeakSet<object>();

/** Marks an error the post showed as its status; still thrown, for the action's `onError` */
export function toldByPost(error: unknown): unknown {
  if (typeof error === 'object' && error !== null) told.add(error);
  return error;
}

export const isToldByPost = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && told.has(error);
