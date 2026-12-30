/**
 * The chat's components for a page drawn from a manifest: with the bundle's whole chat (Marmot too)
 * instead of `@stufftr/chat/web` alone, loaded when a manifest places one
 */

import '@stufftr/chat/components';
import {
  type Component,
  getComponent,
  onComponentsChange,
  registerComponent,
} from '@stufftr/plugins/components';

const WITH_CHAT = ['str-chat', 'str-chat-panel', 'str-ask-to-join', 'str-app-nav'];
const done = new Set<Component>();

/** Also for one registered later: a split bundle doesn't keep the order of its imports */
function useBundledChat(): void {
  for (const id of WITH_CHAT) {
    const component = getComponent(id);
    if (!component || done.has(component)) continue;
    const load = () => Promise.all([component.load?.(), import('./chatSplit')]);
    const bundled = { ...component, load };
    done.add(component).add(bundled);
    registerComponent(bundled);
  }
}
useBundledChat();
onComponentsChange(useBundledChat);
