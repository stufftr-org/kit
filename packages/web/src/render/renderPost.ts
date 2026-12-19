/**
 * @stufftr/web/render - Publishing a post drawn by `<str-render>` (#695): the default `publish`
 * of a `StrPost`'s scope. The fields' checks run first; then the post's values go to the publisher
 * (`publishPost` by default). Field errors it reports are shown at the fields; the `StrPost`
 * element hears how it went (`str-post-status`), and `str-post-published` bubbles from it after.
 */

import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { type PublishOutcome, type PublishRequest, postValues } from '@stufftr/posts';
import type { RenderComponent } from '@stufftr/render/components';
import type { RenderRuntime } from '@stufftr/render/runtime';
import type { ActionBinding, ValidationCheck } from '@stufftr/render/specTypes';
import type { SignedEvent } from '@stufftr/signer';
import { type ConsentPost, postConsent } from './postConsent';
import { postPublisher, postPublishing, postSettings, type QueuedOutcome } from './postSettings';
import type { RenderMessages } from './renderMessages';

/** Fired on a `StrPost` element as publishing goes (it shows the state) */
export const POST_STATUS_EVENT = 'str-post-status';
/** Fired (bubbling) from a `StrPost` element after its post was published */
export const POST_PUBLISHED_EVENT = 'str-post-published';

export interface PostStatusDetail {
  /** `queued`: in the outbox, timed or uploading its files later; `saved`: as a draft */
  state: 'publishing' | 'published' | 'queued' | 'refused' | 'saved';
  message?: string;
  /** A timed post's time (unix seconds) */
  sendAt?: number;
}

/** Fired (bubbling) from a `StrPost` element when its post was put in the outbox (the item) */
export const POST_QUEUED_EVENT = 'str-post-queued';

export interface PostPublishedDetail {
  events: SignedEvent[];
  afterPublishErrors: Error[];
}

/** What the app gives for publishing: all of `PublishRequest` but the post and its values */
export type PublishSettings = Omit<PublishRequest, 'post' | 'values' | 'output'>;

export type Publisher = (request: PublishRequest) => Promise<PublishOutcome>;

/**
 * A post's `rule` checks with its values as their `values` (json-render passes checks only the
 * field's own), and the rule's message where the check has none
 */
export const postChecks = (
  checks: readonly ValidationCheck[],
  post?: Pick<NostrPostManifest, 'rules'>
): ValidationCheck[] =>
  checks.map((check) => {
    if (check.type !== 'rule') return check;
    const rule = post?.rules?.find((r) => r.id === check.args?.name);
    const message = check.message ?? rule?.metadata?.message ?? String(check.args?.name ?? '');
    return { ...check, message, args: { ...check.args, values: { $state: '/post' } } };
  });

/** A field element's checks to register: a post's `rule` checks get its values */
export function fieldChecks(
  valuePath: string | undefined,
  props: unknown,
  post?: Pick<NostrPostManifest, 'rules'>
): ValidationCheck[] | undefined {
  const checks = (props as { checks?: unknown } | undefined)?.checks;
  if (valuePath === undefined || !Array.isArray(checks) || checks.length === 0) return undefined;
  const own = checks as ValidationCheck[];
  return valuePath.startsWith('/post/') ? postChecks(own, post) : own;
}

/** A field's errors: its failed checks, and what publishing refused */
export const fieldErrors = (
  runtime: RenderRuntime,
  valuePath: string | undefined,
  refused: string | undefined
): string[] => [
  ...(valuePath === undefined ? [] : (runtime.results()[valuePath]?.errors ?? [])),
  ...(refused ? [refused] : []),
];

/** A field's entry in the loader's field list */
export const loadedField = (
  post: NostrPostManifest | undefined,
  id: string
): PostField | undefined => post?.fields.find((field) => field.id === id);

/** The actions an element's event runs: its `on`, or a post's `publish` on submit */
export function eventBindings(
  component: RenderComponent,
  on: Readonly<Record<string, unknown>>,
  name: string
): ActionBinding[] {
  const fallback = component.scope === 'post' && name === 'submit' ? { action: 'publish' } : [];
  return [on[name] ?? fallback].flat() as ActionBinding[];
}

export interface PublishRun {
  runtime: RenderRuntime;
  post: NostrPostManifest | undefined;
  output: ActionOutput | undefined;
  settings: PublishSettings;
  publisher: Publisher;
  /** The `StrPost` element, told how it goes */
  element: Element | undefined;
  messages: RenderMessages;
  /** Shows the field errors the publisher reported (none: clears them) */
  showErrors: (errors: Readonly<Record<string, string>>) => void;
}

const tell = (element: Element | undefined, detail: PostStatusDetail) =>
  element?.dispatchEvent(new CustomEvent<PostStatusDetail>(POST_STATUS_EVENT, { detail }));

/** Publishes the post of a scope: its checks, then the publisher. Throws only when it failed */
export async function runPublish(run: PublishRun): Promise<void> {
  const { runtime, element, messages: m } = run;
  if (!run.post) throw new Error(m.noPost);
  run.showErrors({});
  if (!runtime.validateAll().valid) {
    tell(element, { state: 'refused', message: m.checkFields });
    return;
  }
  tell(element, { state: 'publishing' });
  const own = postPublishing(element);
  const consent =
    element?.localName === 'str-post-form' ? postConsent(element as ConsentPost) : undefined;
  try {
    const outcome = await postPublisher(
      own,
      run.publisher
    )({
      ...run.settings,
      ...postSettings(own),
      // The post type as the author agreed to it, and their choices (#598)
      post: consent?.manifest ?? run.post,
      ...(consent ? { choices: consent.choices } : {}),
      values: postValues(runtime.state()),
      ...(run.output ? { output: run.output } : {}),
    });
    if ('refused' in outcome) {
      run.showErrors(outcome.refused.errors);
      tell(element, { state: 'refused', message: outcome.refused.message ?? m.checkFields });
      return;
    }
    if ('queued' in outcome) {
      const { queued } = outcome as QueuedOutcome;
      tell(element, {
        state: 'queued',
        ...(queued.sendAt !== undefined ? { sendAt: queued.sendAt } : {}),
      });
      element?.dispatchEvent(
        new CustomEvent(POST_QUEUED_EVENT, { detail: queued, bubbles: true, composed: true })
      );
      return;
    }
    tell(element, { state: 'published' });
    element?.dispatchEvent(
      new CustomEvent<PostPublishedDetail>(POST_PUBLISHED_EVENT, {
        detail: outcome,
        bubbles: true,
        composed: true,
      })
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    tell(element, { state: 'refused', message });
    throw error;
  }
}
