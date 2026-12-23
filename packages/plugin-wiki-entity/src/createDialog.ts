/**
 * The entity picker's create dialog ("+ Create", "Create page"): a plugin's create form for the
 * entity type (e.g. venues from OpenStreetMap), else `StrPost` composing the type, prefilled,
 * whose `publisher` hands the filled-in page to the picker instead of publishing (Q20 on #698).
 */

import { drawnAs, getManifest } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { Publisher } from '@stufftr/web/render';
import type { CreatedEntity } from '@stufftr/wiki';
import { entityCreatorFor } from '@stufftr/wiki';
import { html } from 'lit';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import type { WikiEntityConfig, WikiEntityData } from './core';
import { type PageForm, pageTags } from './pageDraft';

/** The entity being created in the dialog */
export interface Creating {
  manifest: NostrPostManifest;
  /**
   * How `StrPost` draws it (`drawnAs`): by id or address, or the inline envelope as written;
   * undefined when it has no body (a flat manifest): the dialog says so
   */
  drawn?: ReturnType<typeof drawnAs>;
  prefill: Record<string, unknown>;
  /** A plugin's create form for this type (e.g. venues from OpenStreetMap) */
  creatorTag?: string;
  /** The unlinked entity whose page this is: the created one takes its place */
  replaces?: WikiEntityData;
}

/** What the dialog creates for the picker's entity type; undefined when the type isn't known */
export function creating(
  ref: WikiEntityConfig['entityManifest'],
  prefill: (manifest: NostrPostManifest) => Record<string, unknown>,
  replaces?: WikiEntityData
): Creating | undefined {
  const manifest = getManifest(ref);
  if (!manifest) return undefined;
  return {
    manifest,
    drawn: drawnAs(ref),
    prefill: prefill(manifest),
    creatorTag: entityCreatorFor(manifest)?.tagName,
    ...(replaces ? { replaces } : {}),
  };
}

/** A publisher that hands the page to `onFilled` and publishes nothing */
export const fillingPublisher =
  (onFilled: (form: PageForm) => void): Publisher =>
  async ({ post, values }) => {
    onFilled({ event: { tags: pageTags(post, values) }, formData: values });
    return { events: [], afterPublishErrors: [] };
  };

/** The dialog's body: the plugin's form, else `StrPost` composing the type */
export function renderCreateBody(
  dialog: Creating,
  options: {
    query: string;
    relays: string[];
    /** The publish button's text */
    publishLabel: string;
    /** Said when the type has no body to draw (a flat manifest) */
    noBody: string;
    publisher: Publisher;
    onCreated: (created: CreatedEntity) => void;
  }
) {
  if (dialog.creatorTag) {
    const tag = unsafeStatic(dialog.creatorTag);
    return staticHtml`<${tag}
      .manifest=${dialog.manifest}
      .query=${options.query}
      .relays=${options.relays}
      @wiki-entity-created=${(e: CustomEvent<CreatedEntity>) => options.onCreated(e.detail)}
    ></${tag}>`;
  }
  const drawn = dialog.drawn;
  if (!drawn) return html`<p class="str-message str-error" part="error">${options.noBody}</p>`;
  // Nothing is published or uploaded here: the page goes with the post
  return html`<str-post-form
    mode="compose"
    .postType=${'postType' in drawn ? drawn.postType : undefined}
    .manifest=${'manifest' in drawn ? drawn.manifest : undefined}
    .values=${dialog.prefill}
    .relays=${options.relays}
    .drafts=${false}
    .schedule=${false}
    .uploadLater=${false}
    .hideParts=${['menu']}
    .messages=${{ publish: options.publishLabel }}
    .publisher=${options.publisher}
  ></str-post-form>`;
}
