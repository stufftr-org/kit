/**
 * What a notification shown through the service worker says to it, and the worker to the page when
 * it is pressed: Android shows no others, and only the worker hears of the press. The page
 * (`@stufftr/chat`) and the worker (`@stufftr/pwa/sw`) share it.
 */

/** A notification's `data`: `url`, relative to the app, is opened when no window of it is */
export interface NotificationData {
  url?: string;
  [key: string]: unknown;
}

/** The message a window of the app gets when one was pressed */
export interface NotificationClick {
  type: 'stufftr:notification-click';
  data: NotificationData;
}

export const notificationClick = (data: NotificationData): NotificationClick => ({
  type: 'stufftr:notification-click',
  data,
});

export const isNotificationClick = (message: unknown): message is NotificationClick =>
  (message as NotificationClick | undefined)?.type === 'stufftr:notification-click';
