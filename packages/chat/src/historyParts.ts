/** Messages in parts that fit an entry of a history (an encrypted event holds up to 64 KB) */

import type { ChatMessage } from './types';

const MAX_BYTES = 40_000;

/** Its size inside an event: JSON in JSON */
const sizeOf = (message: ChatMessage): number =>
  new TextEncoder().encode(JSON.stringify(JSON.stringify(message))).length;

export function inParts(messages: readonly ChatMessage[]): ChatMessage[][] {
  const parts: ChatMessage[][] = [];
  let room = 0;
  for (const message of messages) {
    const size = sizeOf(message);
    const last = parts.at(-1);
    if (last && size <= room) {
      last.push(message);
      room -= size;
    } else {
      parts.push([message]);
      room = MAX_BYTES - size;
    }
  }
  return parts;
}
