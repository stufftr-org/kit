/**
 * @stufftr/web/render - <str-render>, the Lit renderer of json-render specs with stufftr's
 * components (#692); by default with the registered ones (#693)
 */

import { registryLookup } from '@stufftr/render/registry';
import { setDefaultLookup } from './render/lookup';

// <str-render> draws the registered components unless given its own `components`
setDefaultLookup(registryLookup);

export { AGGREGATE_DELAY, StrAggregate } from './render/aggregateElement';
export { type AggregateMessages, DEFAULT_AGGREGATE_MESSAGES } from './render/aggregateMessages';
export { composeLinkedHandler, StrComposeLinked } from './render/composeLinked';
export {
  type ComposeLinkedMessages,
  DEFAULT_COMPOSE_LINKED_MESSAGES,
} from './render/composeLinkedMessages';
export { StrDashboard } from './render/dashboardElement';
export { pageHost, watchPageHost } from './render/dashboardHost';
export {
  type DashboardComposerMessages,
  type DashboardMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
  DEFAULT_DASHBOARD_MESSAGES,
} from './render/dashboardMessages';
export { StrFieldFrame } from './render/fieldFrame';
export { defaultLookup, setDefaultLookup } from './render/lookup';
export { POST_SUBMIT_EVENT, StrPostForm } from './render/postElement';
export { DEFAULT_POST_MESSAGES, type PostMessages } from './render/postMessages';
export { StrRender } from './render/renderElement';
export { DEFAULT_RENDER_MESSAGES, type RenderMessages } from './render/renderMessages';
export {
  POST_PUBLISHED_EVENT,
  POST_STATUS_EVENT,
  type PostPublishedDetail,
  type PostStatusDetail,
  type Publisher,
  type PublishSettings,
} from './render/renderPost';
export type { StateChangeDetail } from './render/renderTypes';
export { StrSpecEditor } from './render/specEditor';
export { DEFAULT_SPEC_EDITOR_MESSAGES, type SpecEditorMessages } from './render/specEditorMessages';
