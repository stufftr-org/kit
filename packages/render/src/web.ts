/**
 * @stufftr/render/web - <str-render>, the Lit renderer of json-render specs with stufftr's
 * components (#692); by default with the registered ones (#693)
 */

import { registryLookup } from './registry';
import { setDefaultLookup } from './web/lookup';

// <str-render> draws the registered components unless given its own `components`
setDefaultLookup(registryLookup);

export { DEFAULT_RENDER_MESSAGES, type RenderMessages } from './web/renderMessages';
export { defaultLookup, setDefaultLookup } from './web/lookup';
export { StrRender } from './web/renderElement';
export type { StateChangeDetail } from './web/renderTypes';
export { StrFieldFrame } from './web/fieldFrame';
export { POST_SUBMIT_EVENT, StrPostForm } from './web/postElement';
export { DEFAULT_POST_MESSAGES, type PostMessages } from './web/postMessages';
export {
  POST_PUBLISHED_EVENT,
  POST_STATUS_EVENT,
  type PostPublishedDetail,
  type PostStatusDetail,
  type Publisher,
  type PublishSettings,
} from './web/renderPost';
export { composeLinkedHandler, StrComposeLinked } from './web/composeLinked';
export {
  type ComposeLinkedMessages,
  DEFAULT_COMPOSE_LINKED_MESSAGES,
} from './web/composeLinkedMessages';
export { StrDashboard } from './web/dashboardElement';
export {
  type DashboardComposerMessages,
  type DashboardMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
  DEFAULT_DASHBOARD_MESSAGES,
} from './web/dashboardMessages';
export { pageHost, watchPageHost } from './web/dashboardHost';
export { AGGREGATE_DELAY, StrAggregate } from './web/aggregateElement';
export { type AggregateMessages, DEFAULT_AGGREGATE_MESSAGES } from './web/aggregateMessages';
export { StrSpecEditor } from './web/specEditor';
export { DEFAULT_SPEC_EDITOR_MESSAGES, type SpecEditorMessages } from './web/specEditorMessages';
