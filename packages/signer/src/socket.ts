/**
 * The WebSocket the relay connections open: the page's `WebSocket`, looked up when a connection
 * opens (so a replaced global is used). RxJS, under applesauce-relay, sends only while
 * `readyState` is open; a socket without `readyState` (a test double, some polyfills) gets it
 * from its open, error and close callbacks.
 */

type Handler = ((event?: unknown) => void) | null | undefined;

const OPEN = 1;
const CLOSED = 3;

/** Keeps `readyState` of a socket that has none, from the callbacks it calls */
const withReadyState = (socket: Record<string, unknown>): Record<string, unknown> => {
  let state = 0;
  const track = (name: string, next: number, event: (e: unknown) => unknown) => {
    let handler: Handler = socket[name] as Handler;
    Object.defineProperty(socket, name, {
      configurable: true,
      get: () =>
        handler &&
        ((e?: unknown) => {
          state = next;
          handler?.(event(e));
        }),
      set: (value: Handler) => {
        handler = value;
      },
    });
  };
  track('onopen', OPEN, (e) => e);
  track('onerror', CLOSED, (e) => e ?? new Error('Connection error'));
  // RxJS reads `wasClean` of the close event
  track('onclose', CLOSED, (e) => e ?? { wasClean: false, code: 1006, reason: '' });
  const close = socket.close as ((...args: unknown[]) => void) | undefined;
  socket.close = (...args: unknown[]) => {
    state = CLOSED;
    close?.apply(socket, args);
  };
  Object.defineProperty(socket, 'readyState', { configurable: true, get: () => state });
  return socket;
};

/** Constructor for applesauce-relay's `WebSocket` option */
// biome-ignore lint/complexity/useArrowFunction: called with `new`
export const RelaySocket = function (url: string, protocols?: string | string[]) {
  const socket = new globalThis.WebSocket(url, protocols) as unknown as Record<string, unknown>;
  return typeof socket.readyState === 'number' ? socket : withReadyState(socket);
} as unknown as typeof WebSocket;
