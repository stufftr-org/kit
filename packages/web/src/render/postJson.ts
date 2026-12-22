/**
 * A post's Form / JSON switch (#560 step 5, from its "⋯" menu, composing and editing): its values as
 * JSON (`{ "rating": 4, "review": "…" }`), editable and pasteable. Each change that parses to an
 * object becomes the form's values, checked against the fields as the form is:
 * their errors are listed under the text. For the manifest of manifests the values are the
 * envelope, so this is the manifest editor's JSON mode.
 */

import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { html, nothing, type TemplateResult } from 'lit';
import { drawingRender, postValuesOf } from './postsAround';

/** What the switch needs of its `StrPost` */
export interface JsonPost extends HTMLElement {
  _asJson: boolean;
  _jsonText?: string;
  _jsonProblem?: string;
  _m: { jsonHint: string; notJson: (problem: string) => string };
  requestUpdate(): void;
}

/** Switches between the form and its values as JSON */
export function toggleJson(post: JsonPost): void {
  post._asJson = !post._asJson;
  post._jsonText = undefined;
  post._jsonProblem = undefined;
}

/** The text: as typed, else the form's values */
const textOf = (post: JsonPost): string =>
  post._jsonText ?? JSON.stringify(postValuesOf(drawingRender(post)), null, 2);

/** Typed: kept as typed, and the form's values when it is an object */
function typed(post: JsonPost, text: string): void {
  post._jsonText = text;
  try {
    const values = JSON.parse(text) as unknown;
    if (typeof values !== 'object' || values === null || Array.isArray(values)) {
      throw new Error('{ … }');
    }
    post._jsonProblem = undefined;
    // As the composer's `restart` sets them (`restartPost`)
    drawingRender(post)?.runtime?.set('/post', { ...(values as Record<string, unknown>) });
  } catch (error) {
    post._jsonProblem = error instanceof Error ? error.message : String(error);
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
  const problem = post._jsonProblem;
  const errors = problem ? [] : fieldErrors(post);
  return html`<div class="post-json" part="json">
    <span class="str-hint">${post._m.jsonHint}</span>
    <textarea
      class="str-input str-code"
      part="input"
      rows="12"
      spellcheck="false"
      .value=${textOf(post)}
      @input=${(e: Event) => typed(post, (e.target as HTMLTextAreaElement).value)}
    ></textarea>
    ${problem ? html`<span class="str-message str-error" part="error" role="alert">${post._m.notJson(problem)}</span>` : nothing}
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
 * The events the post's values would publish now, as its post type maps them (#560), or why it
 * can't yet (the fields' problems); files not uploaded yet are as the form holds them
 */
export function unsignedEvents(
  post: HTMLElement & { format?: string }
): { events: UnsignedPreview[] } | { problems: string[] } {
  const render = drawingRender(post);
  if (!render?.post) return { events: [] };
  const result = coordinateEvents(render.post, postValuesOf(render), {
    pubkey: '',
    createdAt: Math.floor(Date.now() / 1000),
    ...(post.format ? { selectedFormatId: post.format } : {}),
  });
  return result.success
    ? { events: result.data.events.map(({ kind, tags, content }) => ({ kind, tags, content })) }
    : { problems: result.error.map((error) => `${error.field}: ${error.message}`) };
}
