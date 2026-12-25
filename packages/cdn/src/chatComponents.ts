/**
 * The chat's components for a page drawn from a manifest: with the bundle's whole chat (Marmot too)
 * instead of `@stufftr/chat/web` alone, loaded when a manifest places one
 */

import '@stufftr/chat/components';
import { getComponent, registerComponent } from '@stufftr/plugins/components';

for (const id of ['str-chat', 'str-chat-panel']) {
  const component = getComponent(id);
  if (component) registerComponent({ ...component, load: () => import('./chatSplit') });
}
