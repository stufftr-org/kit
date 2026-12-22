/**
 * A post's Form / JSON switch (#560 step 5, from its "⋯" menu, composing and editing): its values as
 * JSON (`{ "rating": 4, "review": "…" }`), editable and pasteable. Each change that parses to an
 * object becomes the form's values, checked against the fields as the form is:
 * their errors are listed under the text. For the manifest of manifests the values are the
 * envelope, so this is the manifest editor's JSON mode.
 */

import { NOBODY_PUBKEY } from '@stufftr/core/nostr/event';
import { buildPostEvents } from '@stufftr/posts';
import type { JsonCodec } from '@stufftr/render/manifestForm';
import { html, nothing, type TemplateResult } from 'lit';
import { postPublishing, postSettings } from './postSettings';
import { drawingRender, postsAround, postValuesOf } from './postsAround';

/** What the switch needs of its `StrPost` */
export interface JsonPost extends HTMLElement {
  _asJson: boolean;
  _jsonText?: string;
  /** The values as typing left them: changed since (from outside, e.g. Migrate), the text follows */
  _jsonValues?: string;
  _jsonProblem?: string;
  _m: {
    jsonHint: string;
    notJson: (problem: string) => string;
    jsonRefused: (problem: string) => string;
  };
  requestUpdate(): void;
}

/** The codec of the post or a post around it (the app's, outside the drawn post type) */
const codecOf = (post: JsonPost): JsonCodec | undefined =>
  postsAround<Element & { jsonCodec?: JsonCodec }>(post).find((p) => p.jsonCodec)?.jsonCodec;

/** Switches between the form and its values as JSON */
export function toggleJson(post: JsonPost): void {
  post._asJson = !post._asJson;
  post._jsonText = undefined;
  post._jsonProblem = undefined;
}

/** The text: as typed while the values are as typing left them, else the form's values */
const textOf = (post: JsonPost): string => {
  const values = postValuesOf(drawingRender(post));
  if (post._jsonText !== undefined && JSON.stringify(values) === post._jsonValues)
    return post._jsonText;
  post._jsonText = undefined;
  post._jsonProblem = undefined;
  const codec = codecOf(post);
  return JSON.stringify(codec ? codec.toJson(values) : values, null, 2);
};

/** Typed: kept as typed, and the form's values when it is an object */
function typed(post: JsonPost, text: string): void {
  post._jsonText = text;
  try {
    const values = JSON.parse(text) as unknown;
    if (typeof values !== 'object' || values === null || Array.isArray(values)) {
      throw new Error('{ … }');
    }
    // As the composer's `restart` sets them (`restartPost`); what the codec refuses, not at all
    const json = values as Record<string, unknown>;
    const made = codecOf(post)?.fromJson(json) ?? { success: true, data: { ...json } };
    post._jsonProblem = made.success ? undefined : post._m.jsonRefused(made.error);
    if (made.success) drawingRender(post)?.runtime?.set('/post', made.data);
    post._jsonValues = JSON.stringify(postValuesOf(drawingRender(post)));
  } catch (error) {
    post._jsonValues = JSON.stringify(postValuesOf(drawingRender(post)));
    post._jsonProblem = post._m.notJson(error instanceof Error ? error.message : String(error));
  }
  post.requestUpdate();
}

/** The fields' errors, as the form shows them (`/post/<field>`: its messages) */
const fieldErrors = (post: JsonPost): string[] => {
  const runtime = drawingRender(post)?.runtime as
    | { validateAll?: () => { errors: Record<string, string[]> } }
    | undefined;
  const errors = runtime?.validateAll?.().errors ?? {};
  return Object.entries(errors).flatMap(([path, messages]) =>
    messages.map((message) => `${path.replace(/^\/post\//, '')}: ${message}`)
  );
};

export function renderPostJson(post: JsonPost): TemplateResult {
  // First: values changed from outside drop the typed text and its problem
  const text = textOf(post);
  const problem = post._jsonProblem;
  const errors = problem ? [] : fieldErrors(post);
  return html`<div class="post-json" part="json">
    <span class="str-hint">${post._m.jsonHint}</span>
    <textarea
      class="str-input str-code"
      part="input"
      rows="12"
      spellcheck="false"
      .value=${text}
      @input=${(e: Event) => typed(post, (e.target as HTMLTextAreaElement).value)}
    ></textarea>
    ${problem ? html`<span class="str-message str-error" part="error" role="alert">${problem}</span>` : nothing}
    ${
      errors.length > 0
        ? html`<ul class="str-message str-error" part="error">${errors.map((e) => html`<li>${e}</li>`)}</ul>`
        : nothing
    }
  </div>`;
}

/** An event the post would publish, unsigned: what the "⋯" menu's "Event to publish" shows */
export interface UnsignedPreview {
  kind: number;
  tags: string[][];
  content: string;
}

/**
 * The events the post's values would publish now, built as publishing builds them
 * (`buildPostEvents`, with the post's own settings: format, reply, d-tag, manifest link), or why
 * they can't be yet; files not uploaded yet are as the form holds them (#560)
 */
export function unsignedEvents(
  post: HTMLElement
): { events: UnsignedPreview[] } | { problems: string[] } {
  const render = drawingRender(post);
  if (!render?.post) return { events: [] };
  const settings = postSettings(postPublishing(post));
  // A post the app publishes itself (e.g. a manifest): its publisher's events
  const own = postPublishing(post)?.publisher?.unsigned;
  if (own) return own({ values: postValuesOf(render) });
  const built = buildPostEvents(render.post, postValuesOf(render), {
    pubkey: NOBODY_PUBKEY,
    selectedFormatId: settings.format ?? '',
    ...(settings.manifestRef ? { manifestRef: settings.manifestRef } : {}),
    ...(settings.dTag ? { dTag: settings.dTag } : {}),
    ...(settings.eventTitle ? { eventTitle: settings.eventTitle } : {}),
    ...settings.replyTo,
    ...(settings.extraTags ? { extraTags: settings.extraTags } : {}),
    ...(settings.advanced ? { advanced: true } : {}),
  });
  if ('bundle' in built) {
    return {
      events: built.bundle.events.map(({ kind, tags, content }) => ({ kind, tags, content })),
    };
  }
  const error = built.validationError;
  if (!error) return { events: [] };
  return error.type === 'manifest'
    ? { problems: [error.message] }
    : {
        problems: [
          ...Object.entries(error.errors).map(([field, message]) => `${field}: ${message}`),
          ...(error.message ? [error.message] : []),
        ],
      };
}
