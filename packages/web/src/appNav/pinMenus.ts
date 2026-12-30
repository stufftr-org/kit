/**
 * "Pin to the menu" in posts' "⋯" menus while a menu that takes posts is on the page (#963);
 * <str-post-pin> itself loads when it's opened
 */

import { registerAction } from '@stufftr/plugins/actions';
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { type NavPin, nextPinEnd } from './pins';

/** The menu, as pinning a post needs it */
export interface PinMenu {
  readonly pinned: readonly NavPin[];
  setPinned: (pins: NavPin[]) => void;
}

/** The action's id: `no-pin` around a post leaves it out */
export const PIN_POST_ACTION = 'pin';

// Module state: the menus on the page that take posts
let menus: readonly PinMenu[] = [];

/** The one a post is pinned to: the last that came */
export const pinMenu = (): PinMenu | undefined => menus[menus.length - 1];

/** Offers a menu to posts; returns the function that takes it back */
function offerPins(menu: PinMenu, label: string): () => void {
  menus = [...menus, menu];
  const stop = registerAction({
    place: 'event-menu',
    id: PIN_POST_ACTION,
    label,
    tagName: 'str-post-pin',
    load: () => import('./postPin'),
  });
  return () => {
    menus = menus.filter((other) => other !== menu);
    stop();
  };
}

/** <str-app-nav>, as its pins need it */
interface PinHost extends PinMenu, ReactiveControllerHost {
  readonly posts: boolean;
  readonly flat: boolean;
  readonly _m: { pinPost: string };
}

// A timer can't wait longer than 24 days; a look each day costs nothing
const DAY_MS = 24 * 60 * 60 * 1000;

/** Offers the menu to posts while it takes them, and draws it again when a pin's time is over */
export function followPins(host: PinHost): ReactiveController {
  let stop: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const takeBack = () => {
    stop?.();
    stop = undefined;
  };
  const controller: ReactiveController = {
    hostUpdated: () => {
      clearTimeout(timer);
      if (!host.posts || host.flat) takeBack();
      else stop ??= offerPins(host, host._m.pinPost);
      const next = nextPinEnd(host.pinned);
      if (next === undefined) return;
      const wait = Math.max(next * 1000 - Date.now(), 0) + 1000;
      timer = setTimeout(() => host.requestUpdate(), Math.min(wait, DAY_MS));
    },
    hostDisconnected: () => {
      takeBack();
      clearTimeout(timer);
    },
  };
  host.addController(controller);
  return controller;
}
