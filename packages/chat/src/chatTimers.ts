/** A chat's timer: how its messages disappear, and who may change that */

import { fail, ok } from '@stufftr/core/helpers/result';
import type { Chat } from './chat';
import type { KeptChatSettings } from './keptSettings';
import type { ChatTransport, Conversation, TransportSession } from './types';

interface TimersContext {
  pubkey: string;
  /** An open chat with its transport */
  of: (
    id: string
  ) =>
    | { conversation: Conversation; session: TransportSession; transport: ChatTransport }
    | undefined;
  settings: Pick<KeptChatSettings, 'read' | 'configure'>;
}

export function chatTimers({
  pubkey,
  of,
  settings,
}: TimersContext): Pick<Chat, 'disappearing' | 'setDisappearing'> {
  return {
    disappearing: async (id) => {
      const at = of(id);
      const scope = at?.transport.capabilities.disappearing;
      if (!at || !scope) return undefined;
      if (scope === 'message') {
        const after = (await settings.read(id)).disappearAfter;
        return { ...(after ? { after } : {}), scope, canChange: true };
      }
      const { disappearAfter: after, admins } = at.conversation;
      return { ...(after ? { after } : {}), scope, canChange: admins?.includes(pubkey) ?? false };
    },
    setDisappearing: async (id, seconds) => {
      const at = of(id);
      const scope = at?.transport.capabilities.disappearing;
      if (!at || !scope) return fail("Messages here can't disappear");
      if (scope === 'message') {
        await settings.configure(id, { disappearAfter: seconds });
        return ok(undefined);
      }
      const set = await at.session.setDisappearing?.(at.conversation, seconds);
      return set ?? fail("Messages here can't disappear");
    },
  };
}
