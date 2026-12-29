/** What an entry of the chats in a menu opens, as its id: light, for the stubs of `components.ts` */

/** What an entry of the chats opens: message ids are hex, so the last space ends the chat's id */
export interface ChatEntryTarget {
  conversation: string;
  /** The thread's first message */
  thread?: string;
}

export const chatEntryId = ({ conversation, thread }: ChatEntryTarget): string =>
  thread ? `${conversation} ${thread}` : conversation;

export function chatEntryTarget(id: string): ChatEntryTarget {
  const [, conversation, thread] = /^(.+) ([0-9a-f]{64})$/.exec(id) ?? [];
  return conversation && thread ? { conversation, thread } : { conversation: id };
}
