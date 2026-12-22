/**
 * @stufftr/web/render - <str-render>, the Lit renderer of json-render specs with stufftr's
 * components (#692); by default with the registered ones (#693)
 */

// <str-render> draws the registered components unless given its own `components` (./render/lookup).
// The editors are entries of their own, so a page that only shows posts doesn't load them:
// `@stufftr/web/manifest-editor` (a `StrPost` writing a manifest); the spec editor is
// `@stufftr/plugin-spec/spec-editor`

export { AGGREGATE_DELAY, StrAggregate } from './render/aggregateElement';
export { type AggregateMessages, DEFAULT_AGGREGATE_MESSAGES } from './render/aggregateMessages';
export { composeLinkedHandler, StrComposeLinked } from './render/composeLinked';
export {
  type ComposeLinkedMessages,
  DEFAULT_COMPOSE_LINKED_MESSAGES,
} from './render/composeLinkedMessages';
export { StrDashboard } from './render/dashboardElement';
export { pageHost, watchPageHost } from './render/dashboardHost';
export { type DashboardMessages, DEFAULT_DASHBOARD_MESSAGES } from './render/dashboardMessages';
export { StrFieldFrame } from './render/fieldFrame';
export { defaultLookup, setDefaultLookup } from './render/lookup';
export { POST_SUBMIT_EVENT, StrPostForm } from './render/postElement';
export {
  POST_PUBLISHED_EVENT,
  POST_STATUS_EVENT,
  type PostPublishedDetail,
  type PostStatusDetail,
  type Publisher,
  type PublishSettings,
} from './render/postEvents';
export { DEFAULT_POST_MESSAGES, type PostMessages } from './render/postMessages';
export { StrRender } from './render/renderElement';
export { DEFAULT_RENDER_MESSAGES, type RenderMessages } from './render/renderMessages';
export type { StateChangeDetail } from './render/renderTypes';
