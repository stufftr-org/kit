/** Items of a message's menu that work the same in every chat: forward, save */

import { saveFiles } from '../browser/forward';
import type { TimelineEntry } from '../timeline';
import type { RowContext } from './messageRow';

export const messageItems = (
  entry: TimelineEntry,
  { chat, conversation, level, messages: m, on }: RowContext
): Array<{ label: string; run: () => void }> => {
  const { message } = entry;
  const show = async (label: string, tagName: string, load: () => Promise<unknown>) => {
    await load();
    const view = document.createElement(tagName);
    on.show(label, Object.assign(view, { chat, conversation, level, entry, messages: m }));
  };
  return [
    {
      label: m.forward,
      run: () => void show(m.forward, 'str-chat-forward', () => import('./forwardElement')),
    },
    ...(chat.attachments(message).length > 0
      ? [{ label: m.save, run: () => void saveFiles(chat, message).then(on.report) }]
      : []),
  ];
};
