/**
 * @stufftr/web/render - Publishing a post drawn by `<str-render>` (#695): the default `publish`
 * of a `StrPost`'s scope. The fields' checks run first; then the post's values go to the publisher
 * (`publishPost` by default). Field errors it reports are shown at the fields; the `StrPost`
 * element hears how it went (`str-post-status`), and `str-post-published` bubbles from it after.
 */

import { missingUploadsIn } from '@stufftr/local';
import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import { withFieldRelays } from '@stufftr/manifest/fieldRelays';
import { hiddenRequiredFields } from '@stufftr/manifest/hiddenRequired';
import { fieldLabel } from '@stufftr/manifest/manifest';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import {
  DEFAULT_PUBLISH_MESSAGES,
  type PublishRefusal,
  postValues,
  standardsWarnings,
  waitForUploads,
} from '@stufftr/posts';
import {
  fieldInputRelays,
  type ManifestRelaysContext,
  type RenderComponent,
} from '@stufftr/render/components';
import type { Confirmation, RenderRuntime } from '@stufftr/render/runtime';
import type { ActionBinding, ValidationCheck } from '@stufftr/render/specTypes';
import { SIGNING_EVENT, type SigningDetail } from '@stufftr/signer';
import { isWithin } from '@stufftr/ui/web';
import { type ConsentPost, postConsent } from './postConsent';
import {
  POST_PUBLISHED_EVENT,
  POST_QUEUED_EVENT,
  POST_STATUS_EVENT,
  type PostPublishedDetail,
  type PostStatusDetail,
  type Publisher,
  type PublishSettings,
} from './postEvents';
import { postPublisher, postPublishing, postSettings, type QueuedOutcome } from './postSettings';
import { postsAround, showsStandards } from './postsAround';
import type { AskedPublish } from './publishGuard';
import { toldByPost } from './renderFailures';
import type { RenderMessages } from './renderMessages';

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
  /** The relays the post type names: used, or not (`manifestRelays`, the reader's device) */
  manifestRelays?: ManifestRelaysContext;
  settings: PublishSettings;
  publisher: Publisher;
  /** The `StrPost` element, told how it goes */
  element: Element | undefined;
  messages: RenderMessages;
  /** Asks the author to confirm (a dialog); resolves to whether they did */
  confirm: (confirmation: Confirmation) => Promise<boolean>;
  /** Whether the values are still those the user agreed to, when asked (`askedPublish`) */
  agreed?: ReturnType<AskedPublish['start']>;
  /** Shows the field errors the publisher reported (none: clears them) */
  showErrors: (errors: Readonly<Record<string, string>>) => void;
}

const tell = (element: Element | undefined, detail: PostStatusDetail) =>
  element?.dispatchEvent(new CustomEvent<PostStatusDetail>(POST_STATUS_EVENT, { detail }));

/** Follows the signer's unanswered requests while publishing (`stufftr:signing`) */
function watchSigning(onChange: () => void) {
  let signing = false;
  const listen = (event: Event) => {
    signing = (event as CustomEvent<SigningDetail>).detail.pending > 0;
    onChange();
  };
  globalThis.addEventListener?.(SIGNING_EVENT, listen);
  return {
    isSigning: () => signing,
    stop: () => globalThis.removeEventListener?.(SIGNING_EVENT, listen),
  };
}

/** What a published post says: nothing published but its steps, or after-publish failures */
const publishedMessage = (outcome: PostPublishedDetail, m: RenderMessages): string | undefined => {
  if (outcome.afterPublishErrors.length > 0)
    return m.afterPublishFailed(outcome.afterPublishErrors.map((error) => error.message));
  return outcome.events.length === 0 ? m.doneWithoutPost : undefined;
};

/** The post's values once its files are uploaded; refused when an upload failed or is elsewhere */
async function uploadedValues(
  runtime: RenderRuntime,
  m: RenderMessages,
  onStep: (step: string) => void
): Promise<{ values: Record<string, unknown> } | { refused: string }> {
  try {
    await waitForUploads(DEFAULT_PUBLISH_MESSAGES, onStep);
  } catch (error) {
    return { refused: error instanceof Error ? error.message : String(error) };
  }
  const values = postValues(runtime.state());
  return missingUploadsIn(values).length > 0 ? { refused: m.filesElsewhere } : { values };
}

/** The uploaded values, those the user agreed to when asked: changed since, asked again */
async function agreedValues(
  run: PublishRun,
  onStep: (step: string) => void
): ReturnType<typeof uploadedValues> {
  for (;;) {
    const ready = await uploadedValues(run.runtime, run.messages, onStep);
    const agreed = 'refused' in ready ? 'unchanged' : ((await run.agreed?.()) ?? 'unchanged');
    if (agreed === 'unchanged') return ready;
    if (agreed === 'no') return { refused: run.messages.notPublished };
  }
}

/** A refusal in words: its message, else its errors of ids that aren't fields (nothing marks them) */
function refusedText(
  { post, messages: m }: PublishRun,
  { errors, message }: PublishRefusal
): string {
  if (message) return message;
  const unmarked = Object.keys(errors).filter((id) => !loadedField(post, id));
  if (unmarked.length > 0) return unmarked.map((id) => errors[id]).join(' ');
  return Object.keys(errors).length > 0 ? m.checkFields : m.notPublished;
}

/** Says how publishing ended (refused, queued, published) and fires the element's event */
function tellOutcome(run: PublishRun, outcome: PublisherOutcome): void {
  const { element, messages: m } = run;
  if ('refused' in outcome) {
    run.showErrors(outcome.refused.errors);
    tell(element, { state: 'refused', message: refusedText(run, outcome.refused) });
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
  const message = publishedMessage(outcome, m);
  tell(element, { state: 'published', ...(message ? { message } : {}) });
  element?.dispatchEvent(
    new CustomEvent<PostPublishedDetail>(POST_PUBLISHED_EVENT, {
      detail: outcome,
      bubbles: true,
      composed: true,
    })
  );
}

/** Publishes the post of a scope: its checks, then the publisher. Throws only when it failed */
type PublisherOutcome = Awaited<ReturnType<ReturnType<typeof postPublisher>>>;

export async function runPublish(run: PublishRun): Promise<void> {
  const { runtime, element, messages: m } = run;
  if (!run.post) throw new Error(m.noPost);
  run.showErrors({});
  // A required field the page or preset hides with no value: said at the post (Q22 on #698)
  const hidden = element ? postsAround<Element & { hideFields?: string[] }>(element) : [];
  const unfilled = hiddenRequiredFields(
    run.post.fields,
    hidden.map((post) => post.hideFields),
    postValues(runtime.state())
  );
  if (unfilled.length > 0) {
    tell(element, { state: 'refused', message: m.hiddenRequired(unfilled.map(fieldLabel)) });
    return;
  }
  if (!runtime.validateAll().valid) {
    tell(element, { state: 'refused', message: m.checkFields });
    return;
  }
  // The step that runs (uploads, linked pages, the post), or the signer it waits for
  let step: string | undefined;
  const say = () => {
    const message = signing.isSigning() ? m.stepSigning : step;
    tell(element, { state: 'publishing', ...(message ? { message } : {}) });
  };
  const signing = watchSigning(say);
  const onStep = (started: string) => {
    step = started;
    say();
  };
  say();
  const ready = await agreedValues(run, onStep);
  if ('refused' in ready) {
    signing.stop();
    tell(element, { state: 'refused', message: ready.refused });
    return;
  }
  const { values } = ready;
  const own = postPublishing(element);
  const consent =
    element?.localName === 'str-post' ? postConsent(element as ConsentPost) : undefined;
  try {
    const outcome = await postPublisher(
      own,
      run.publisher
    )({
      ...run.settings,
      ...postSettings(own),
      // The post type as the author agreed to it, and their choices (#598)
      // The relays its fields name: those drawing it may use (review 6482859972)
      post: withFieldRelays(consent?.manifest ?? run.post, (input) => fieldInputRelays(input, run)),
      ...(consent ? { choices: consent.choices } : {}),
      values,
      ...(run.output ? { output: run.output } : {}),
      // A kind publisher's check couldn't tell (a relay didn't answer): the author decides (Q23)
      confirmUnchecked: (messages) =>
        run.confirm({
          title: m.uncheckedTitle,
          message: messages.join(' '),
          confirmLabel: m.publishAnyway,
        }),
      // Posts that may be the same one are already there (#956), unless the page turned it off
      ...(element && isWithin(element, 'no-similar')
        ? {}
        : {
            confirmSimilar: (messages: string[]) =>
              run.confirm({
                title: m.similarTitle,
                message: messages.join(' '),
                confirmLabel: m.publishAnyway,
              }),
          }),
      onStep,
      isSigning: signing.isSigning,
    });
    tellOutcome(run, outcome);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    tell(element, { state: 'refused', message });
    // Said at the post: not again as the page's failure (#705)
    throw element?.localName === 'str-post' ? toldByPost(error) : error;
  } finally {
    signing.stop();
  }
}

/**
 * Tells the root post's element what its values would publish that the NIPs don't define, where
 * it shows them (`standards`); none otherwise
 */
export function warnStandards(
  element: Element | undefined,
  post: NostrPostManifest,
  runtime: RenderRuntime,
  format: PublishSettings['format']
): void {
  if (!element || !('standardsWarnings' in element)) return;
  (element as { standardsWarnings?: unknown }).standardsWarnings = showsStandards(element)
    ? standardsWarnings(post, postValues(runtime.state()), format)
    : [];
}
