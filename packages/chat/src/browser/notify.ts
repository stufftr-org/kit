/** Notifications while the app is open (a page or an installed app), for every account */

import { isNotificationClick } from '@stufftr/core/helpers/notificationClick';
import type { Chat } from '../chat';
import { type ChatNotification, notifyMessages } from '../notifications';
import { nameOf, plainText } from '../people';
import { chatHash } from './address';

export interface ShowNotificationsOptions {
  /** The notification's title; default: the sender, and the account when there are several */
  title?: (notification: ChatNotification) => string;
  /** The text; default the message's. Return '' to keep messages off the lock screen. */
  text?: (notification: ChatNotification) => string;
  icon?: string;
  /** Whether the user is looking at that chat now: no notification then */
  isShown?: (notification: ChatNotification) => boolean;
  onClick?: (notification: ChatNotification) => void;
  /**
   * The app's address with that chat open: where a press leads when the app was closed meanwhile;
   * default `#chat=<id>`, as `keepChatInAddress` has it
   */
  url?: (notification: ChatNotification) => string;
}

// Module state: whether the app shows notifications, so the chat list may offer them
let shown = 0;

/**
 * The chat list may offer notifications: the app shows them (`showNotifications`), the browser has
 * them, and the user hasn't answered yet
 */
export const mayOfferNotifications = (): boolean =>
  shown > 0 && 'Notification' in globalThis && Notification.permission === 'default';

/** Asks for permission; call it from a click, browsers refuse it otherwise */
export const allowNotifications = async (): Promise<boolean> =>
  'Notification' in globalThis && (await Notification.requestPermission()) === 'granted';

export const notificationsAllowed = (): boolean =>
  'Notification' in globalThis && Notification.permission === 'granted';

/** Shows new messages as notifications, when the user allowed them; returns how to stop */
export function showNotifications(
  chats: readonly Chat[],
  options: ShowNotificationsOptions = {}
): () => void {
  const nicknamesFor = (pubkey: string) => chats.find((c) => c.pubkey === pubkey)?.nicknames();
  const title = ({ pubkey, message }: ChatNotification) => {
    const names = nicknamesFor(pubkey);
    return chats.length > 1
      ? `${nameOf(message.pubkey, names)} → ${nameOf(pubkey, names)}`
      : nameOf(message.pubkey, names);
  };
  // Those shown through the service worker, which says when one is pressed
  const pressable = new Map<string, ChatNotification>();
  const onPressed = ({ data: message }: MessageEvent): void => {
    if (!isNotificationClick(message)) return;
    const { tag, url } = message.data;
    const notification = pressable.get(String(tag));
    if (notification) options.onClick?.(notification);
    // Shown before this page was loaded
    else if (url) window.location.assign(new URL(url, document.baseURI));
  };
  const show = async (notification: ChatNotification): Promise<void> => {
    if (!notificationsAllowed()) return;
    const { pubkey, conversation, message } = notification;
    const heading = (options.title ?? title)(notification);
    const tag = `${pubkey}:${conversation.id}`;
    const details = {
      body: (options.text ?? (() => plainText(message.content).slice(0, 200)))(notification),
      tag,
      data: { tag, url: options.url?.(notification) ?? chatHash(conversation.id, null) },
      ...(options.icon ? { icon: options.icon } : {}),
    };
    try {
      const shown = new Notification(heading, details);
      shown.onclick = () => {
        window.focus();
        options.onClick?.(notification);
        shown.close();
      };
    } catch {
      // Android only shows them through the service worker
      pressable.set(tag, notification);
      await (await navigator.serviceWorker?.getRegistration())?.showNotification(heading, details);
    }
  };
  shown++;
  navigator.serviceWorker?.addEventListener('message', onPressed);
  const stop = notifyMessages(
    chats,
    (notification) => void show(notification),
    (notification) =>
      document.visibilityState === 'visible' && (options.isShown?.(notification) ?? true)
  );
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    shown--;
    navigator.serviceWorker?.removeEventListener('message', onPressed);
    stop();
  };
}
