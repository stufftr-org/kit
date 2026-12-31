/**
 * The outbox in `StrPost`'s publish area (#698, Q14), as options of its one send button (#721):
 * "Publish at…" with `schedule` (a timed post waits in the outbox, `postPublisher`), "Save draft"
 * with `drafts`
 * (the post's values saved in the browser outbox; `draftId` names the draft it replaces, removed
 * once the post is published). Both read from the `StrPost` and the posts around it, so an app sets
 * them on the `StrPost` that draws a post type.
 */

import { deferredUpload } from '@stufftr/local';
import { prefersUploadLater, rememberUploadLater } from '@stufftr/local/browser';
import '@stufftr/ui/web/split-button';
import { spaces } from '@stufftr/local/private';
import { isEnvelope } from '@stufftr/manifest/envelope';
import {
  draftPublish,
  type SaveDraftOptions,
  unencryptedFilesIn,
  withoutFile,
} from '@stufftr/posts';
import { MANIFEST_DRAFT, manifestDraftOf } from '@stufftr/posts/browser';
import type { JsonCodec } from '@stufftr/render/manifestForm';
import { html, nothing, type TemplateResult } from 'lit';
import { addFilesToComposer } from '../composerFiles';
import { removeDraft, renderComposerMenu, saveComposerDraft } from '../composerOutbox';
import { composerSpace } from '../composerSpace';
import { renderSendAt } from '../composerSubmit';
import './unencryptedFiles';
import './waitingNote';
import { otherVersions } from './otherVersions';
import { MANIFEST_DRAFT_EVENT } from './postEvents';
import { postFormat } from './postFormat';
import { postHiddenParts } from './postHidden';
import { type JsonPost, jsonNotInForm, toggleJson, unsignedEvents } from './postJson';
import { lastingPostType } from './postManifest';
import type { PostMessages } from './postMessages';
import { editManifestAt } from './postOther';
import { type PostPublishing, placedPostType, postPublishing, postSettings } from './postSettings';
import { drawingRender, FIELD_HOSTS, postsAround, postValuesOf } from './postsAround';

/** What the outbox part reads and sets of a `StrPost` */
export interface OutboxPost extends HTMLElement {
  schedule: boolean;
  drafts: boolean;
  /** Offers "On Wi-Fi only" for its files (#721) */
  uploadLater: boolean;
  draftId?: string;
  sendAt?: number;
  /** The private space it goes to ('' for everyone) */
  space?: string;
  postType?: string;
  dTag?: string;
  aiDraft?: boolean | undefined;
  jsonCodec?: JsonCodec;
  _m: PostMessages;
  _busy: boolean;
}

/** A draft's post type: where it is published, else as written, else (an app's own) its fields */
const draftType = (post: OutboxPost, publishing: PostPublishing | undefined) =>
  postsAround<OutboxPost>(post).map(lastingPostType).find(Boolean) ??
  postSettings(publishing).manifestRef ??
  placedPostType(post) ??
  drawingRender(post)?.post;

/** What came of saving a draft, as the post's status shows it */
type DraftStatus = { state: 'saved' | 'refused'; message: string };

/** Saves the post's values as a draft, or says why it couldn't */
export async function saveDraftOf(post: OutboxPost): Promise<DraftStatus> {
  const refused = (message: string): DraftStatus => ({ state: 'refused', message });
  const notInForm = jsonNotInForm(post as unknown as JsonPost);
  if (notInForm) return refused(notInForm);
  const around = postsAround<OutboxPost>(post);
  const drawn = drawingRender(post);
  const publishing = postPublishing(post);
  const { dTag, aiDraft, ...settings } = postSettings(publishing);
  // Never this page's own ref of an inline manifest: it means nothing after a reload (#705 review)
  const manifest = draftType(post, publishing);
  if (!drawn?.runtime || !manifest) return refused(post._m.typeNotLoaded);
  const draftId = around.find((p) => p.draftId)?.draftId;
  // A manifest being written is kept as itself, not as its form's fields (#942)
  const written = around.find((p) => p.jsonCodec)?.jsonCodec?.toJson(postValuesOf(drawn));
  const own = isEnvelope(written) ? written : undefined;
  const space = publishing?.space;
  // Who is signed in, found as publishing finds it: the signer is asked (#691)
  const item = await saveComposerDraft({
    manifest: own ? MANIFEST_DRAFT : (manifest as SaveDraftOptions['manifest']),
    formData: own ? { ...own } : postValuesOf(drawn),
    ...(own ? { title: String(own.metadata?.name ?? own.id ?? '') } : {}),
    draftId,
    // An edit of an addressable post stays one, and it goes where it would: its private space, or
    // everyone on a page with a group (#785)
    ...(dTag !== undefined ? { dTag } : {}),
    ...(aiDraft ? { aiDraft } : {}),
    publish: draftPublish(settings),
    ...(space !== undefined ? { space } : {}),
    autoPublish: true,
  });
  if (!item) return refused(post._m.signInToSave);
  for (const p of around) if (p.draftId === draftId) p.draftId = item.id;
  post.draftId = item.id;
  const saved = manifestDraftOf(item);
  if (saved) {
    const detail = { address: saved.address };
    post.dispatchEvent(
      new CustomEvent(MANIFEST_DRAFT_EVENT, { detail, bubbles: true, composed: true })
    );
  }
  return { state: 'saved', message: post._m.draftSaved };
}

/** The form empty again after its draft was saved; that one stays */
export function writeAnother(post: OutboxPost): void {
  for (const p of postsAround<OutboxPost>(post)) p.draftId = undefined;
  restartPost(post);
}

/** Once published: the draft it was is removed */
export function publishedFromDraft(post: OutboxPost): void {
  const around = postsAround<OutboxPost>(post);
  const draftId = around.find((p) => p.draftId)?.draftId;
  if (draftId) void removeDraft(draftId);
  for (const p of around) {
    p.draftId = undefined;
    p.sendAt = undefined;
    p.aiDraft = undefined;
  }
}

/** Takes a deleted file out of the post's values (#790) */
function takeOutFile(post: OutboxPost, url: string): void {
  const drawn = drawingRender(post);
  const values = postValuesOf(drawn);
  for (const [id, value] of Object.entries(withoutFile(values, url))) {
    if (JSON.stringify(value) !== JSON.stringify(values[id])) {
      drawn?.runtime?.set(`/post/${id}`, value);
    }
  }
}

/** Starts the post again with these values (AI fill sets them, an opened draft too) */
export function restartPost(post: Element, values: Record<string, unknown> = {}): void {
  drawingRender(post)?.runtime?.set('/post', { ...values });
  // A new post: nothing in it touched yet, so no "… is required" on what was just cleared
  const frames = (post as { _frames?: () => { _restart?: () => void }[] })._frames?.() ?? [];
  for (const frame of frames) frame._restart?.();
}

/**
 * The post as the composer's "⋯" menu takes it (`MenuComposer`): its post type, `restart` for
 * its `composer-menu` items (AI fill), and a draft opened from its queue (`outbox-edit`) as its
 * post type and values. A draft of an inline manifest isn't opened (`StrPost` draws post types
 * by address or id)
 */
function menuComposer(post: OutboxPost) {
  const around = postsAround<OutboxPost>(post);
  const outer = around.find((p) => p.postType);
  return {
    hideMenu: postHiddenParts(post).has('menu'),
    // The Form / JSON switch (#560): composing and editing
    json: {
      get on() {
        return (post as unknown as JsonPost)._asJson;
      },
      toggle: () => toggleJson(post as unknown as JsonPost),
    },
    unsigned: () => unsignedEvents(post),
    get manifest() {
      return drawingRender(post)?.post;
    },
    set manifest(_value: unknown) {
      // An inline manifest of a draft: not drawn by StrPost
    },
    get manifestRef() {
      return around.map(lastingPostType).find(Boolean);
    },
    set manifestRef(ref: string | undefined) {
      if (ref && outer) outer.postType = ref;
    },
    set prefill(values: Record<string, unknown> | undefined) {
      restartPost(post, values);
    },
    openManifest: (manifest: Record<string, unknown>) => void editManifestAt(post, manifest),
    set draftId(id: string | undefined) {
      for (const p of around) p.draftId = id;
    },
    set dTag(value: string | undefined) {
      // A draft of an addressable post: published under its d-tag again
      if (outer) outer.dTag = value;
    },
    set space(value: string | undefined) {
      // A draft goes where it was saved to go (#785); not open here: publishing refuses it
      post.space = value;
    },
    /** The form's values now, e.g. for AI fill, which keeps them (#935) */
    get values() {
      return postValuesOf(drawingRender(post));
    },
    /** Fields shown but not editable, which AI fill leaves alone */
    get fixedFields() {
      const hosts = postsAround<Element & { readonlyFields?: string[] }>(post, FIELD_HOSTS);
      return hosts.flatMap((host) => host.readonlyFields ?? []);
    },
    get format() {
      return postFormat(post);
    },
    // On the app's own `StrPost`, over what its picker had: the app may set it again
    set format(id: string | undefined) {
      for (const p of around as (OutboxPost & { format?: string })[]) p.format = undefined;
      const [last] = around.slice(-1) as (OutboxPost & { format?: string })[];
      if (last) last.format = id;
    },
    get aiDraft() {
      return around.some((p) => p.aiDraft);
    },
    set aiDraft(on: boolean | undefined) {
      for (const p of around) p.aiDraft = on;
    },
    otherVersions: () => otherVersions(postPublishing(post), drawingRender(post)?.post),
    addFiles: (files: File[]) => addFilesToComposer(post, files),
    fileOf: (url: string) => deferredUpload(url)?.file,
    restart: (values?: Record<string, unknown>) => restartPost(post, values),
    // An open draft: "Delete draft…" removes it from the outbox and starts the post anew (Q40.4)
    get deleteDraft() {
      const id = around.find((p) => p.draftId)?.draftId;
      if (!id) return undefined;
      return async () => {
        await removeDraft(id);
        for (const p of around) p.draftId = undefined;
        restartPost(post);
      };
    },
  };
}

/** The "⋯" menu of a post composed or edited: its queue, drafts, Embed / Share, AI fill */
export const renderComposeMenu = (post: OutboxPost) => renderComposerMenu(menuComposer(post));

/** The next full hour, as "Publish at…" first proposes */
const nextHour = (): number => Math.ceil(Date.now() / 3_600_000) * 3600;

/** What the send button needs of the `StrPost` around the outbox part */
export interface SendButton {
  /** The button's text: "Publish", "Save changes" */
  label: string;
  submit: () => void;
  onSaved: (status: DraftStatus) => void;
  /** Offers where it goes: everyone or an open private space */
  where: boolean;
}

const item = (
  label: string,
  onClick: () => void,
  checked?: boolean,
  role: 'menuitemradio' | 'menuitemcheckbox' = 'menuitemradio'
) =>
  html`<button
    type="button"
    slot="menu"
    class="str-menu-item"
    role=${checked === undefined ? 'menuitem' : role}
    aria-checked=${checked === undefined ? nothing : String(checked)}
    @click=${onClick}
  >
    ${checked ? '✓ ' : ''}${label}
  </button>`;

/** Which posts wait already, where this one could */
const waitingNote = (canWait: boolean, m: PostMessages) =>
  canWait
    ? html`<str-waiting-note
        exportparts="button, dialog, header"
        .text=${m.waitingPosts}
      ></str-waiting-note>`
    : nothing;

/**
 * One send button with its options in ▾ (#721): publish now (a chosen time is dropped);
 * "Publish at…" (`schedule`), which shows the time below and "Schedule" on the button; "Save draft" (`drafts`); "On Wi-Fi only" (`uploadLater`); and where it goes: everyone or each open
 * private space, the chosen one on the button ("Publish to Prague punks"). Without options, a
 * plain button. `warning`: files of a post for a private space that anyone could open (#790);
 * `waiting`: which posts wait already
 */
export function renderSendButton(
  post: OutboxPost,
  send: SendButton
): {
  button: TemplateResult;
  sendAt: TemplateResult | typeof nothing;
  warning: TemplateResult | typeof nothing;
  waiting: TemplateResult | typeof nothing;
} {
  const around = postsAround<OutboxPost>(post);
  const m = post._m;
  const schedule = around.some((p) => p.schedule);
  const drafts = around.some((p) => p.drafts);
  // One setting with the photo field's checkbox and "Add media" (#721, #691 round 7)
  const wifi = around.some((p) => p.uploadLater);
  const writable = send.where ? spaces().filter((space) => !space.readonly) : [];
  // The post's space, else its page's group (`/host/space`, `postPublishing`)
  const publishing = postPublishing(post);
  const current = publishing?.space ?? '';
  const chosen = writable.find((s) => s.id === current);
  const choose = (space: string) => {
    post.space = space;
  };
  const timed = schedule && post.sendAt !== undefined;
  const label = timed ? m.schedule : chosen ? m.publishTo(chosen.name) : send.label;
  const setSendAt = (value: number | undefined) => {
    // Removed at every post around it: one of them may have been given the time
    for (const p of value === undefined ? around : []) p.sendAt = undefined;
    post.sendAt = value;
  };
  const publishNow = () => {
    setSendAt(undefined);
    send.submit();
  };
  const options = [
    ...(schedule
      ? [
          item(m.publishAt, () => {
            post.sendAt ??= nextHour();
          }),
        ]
      : []),
    ...(drafts ? [item(m.saveDraft, async () => send.onSaved(await saveDraftOf(post)))] : []),
    ...(wifi
      ? [
          item(
            m.onWifiOnly,
            () => {
              rememberUploadLater(!prefersUploadLater());
            },
            prefersUploadLater(),
            'menuitemcheckbox'
          ),
        ]
      : []),
    ...(writable.length > 0
      ? [
          html`<hr slot="menu" class="str-divider" role="separator" />`,
          item(m.everyone, () => choose(''), !chosen),
          ...writable.map((s) => item(s.name, () => choose(s.id), s.id === chosen?.id)),
        ]
      : []),
  ];
  // Where it really goes: a reply goes to its private post's space
  const isPrivate =
    composerSpace({
      space: publishing?.space,
      replyToEventId: publishing?.replyTo?.replyToEventId,
    }) !== '';
  const open = isPrivate ? unencryptedFilesIn(postValuesOf(drawingRender(post))) : [];
  // Kept while it is empty: it says what came of deleting the last file
  const warning = isPrivate
    ? html`<str-unencrypted-files
        exportparts="message, button, media"
        .files=${open}
        .messages=${m.unencryptedFiles}
        @str-file-deleted=${(e: CustomEvent<string>) => takeOutFile(post, e.detail)}
      ></str-unencrypted-files>`
    : nothing;
  const sendAt = timed ? renderSendAt({ value: post.sendAt, onChange: setSendAt }, m) : nothing;
  const button =
    options.length === 0
      ? html`<button
          class="str-button str-filled"
          part="button primary"
          ?disabled=${post._busy}
          @click=${send.submit}
        >
          ${label}
        </button>`
      : html`<str-split-button
          exportparts="button, primary, menu"
          label=${label}
          ?disabled=${post._busy}
          @str-press=${send.submit}
        >
          ${item(m.publishNow, publishNow)} ${options}
        </str-split-button>`;
  return { button, sendAt, warning, waiting: waitingNote(schedule || wifi, m) };
}
