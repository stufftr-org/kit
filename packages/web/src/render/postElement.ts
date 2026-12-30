/**
 * @stufftr/web/render - <str-post>: the element of `StrPost` (#695). `<str-render>` places
 * the post's fields inside it and keeps their values in the post's scope; this element adds what
 * a post has around them:
 *
 * - in compose and edit mode, the Publish button (`str-post-submit`, which `<str-render>` turns
 *   into the post's `submit`: `publish` unless `on.submit` says otherwise) and how publishing goes;
 * - in view mode with an `event`, an `address` (or the app's `.events`) and nothing inside, the
 *   post (#698): its post type's body (`postType`, else the one the event names, else its kind's)
 *   drawn with the post's values and the page as `/host/event`, so its fields show their views
 *   and its lists the posts linking it; inside a `<str-compose-linked>` for their "Add". Around it
 *   the post's card (`<str-post-card>`: author and time, actions, the ⋯ menu, source, linked posts,
 *   update comments and suggestions, raw data, Edit). With `thread`, its comments and reactions
 *   too (`<str-post-address thread>`, which draws the post this way);
 * - with `postType`, that post type's body, loaded and drawn in its own `<str-render>`; in compose
 *   or edit mode with an `event` and no `postType`, the post type the event names, else its kind's.
 *   Its values: `values`, else the edited `event`'s. Publishing reads `format`, `replyTo`, `space`
 *   and, editing an addressable event, its `d` tag (`postSettings`).
 */

import { UPLOAD_LATER_EVENT } from '@stufftr/local/browser';
import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import type { EventStandardsIssue } from '@stufftr/manifest/standardsCheck';
import type { Template } from '@stufftr/manifest/template';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { readerForKind } from '@stufftr/plugins/kindReaders';
import { valuesFromEvents, viewValuesFromEvent } from '@stufftr/posts';
import type { RenderMode } from '@stufftr/render/components';
import type { JsonCodec } from '@stufftr/render/manifestForm';
import type { PostPage } from '@stufftr/render/postPage';
import type { HostState } from '@stufftr/render/runtime';
import type { Spec } from '@stufftr/render/specTypes';
import type { SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { composeFormStyles } from '../composeFormStyles';
import { composerDefaults } from '../composerDefaults';
import type { PostMenuMessages } from '../postMenuMessages';
import { FIELD_ISSUES_EVENT, type FieldIssues, issuesOf } from './fieldIssues';
import { bindManifestEvent } from './manifestEditor';
import type { PostCardMessages } from './postCard';
import { withEditedVersion } from './postEdits';
import { POST_STATUS_EVENT, type PostStatusDetail, type Publisher } from './postEvents';
import { renderTypePart } from './postFormParts';
import { jsonNotInForm, renderPostJson } from './postJson';
import { bindManifest, ownPostType, unbindManifest } from './postManifest';
import { DEFAULT_POST_MESSAGES, type PostMessages } from './postMessages';
import { pageInput, renderPagePart, tellLoaded, viewedEvent } from './postPagePart';
import { renderPublishPart } from './postPublishPart';
import { redrawInside } from './postRedraw';
import type { PostReplyTo } from './postSettings';
import { postStyles } from './postStyles';
import { drawnFor } from './postsAround';
import { lostLink } from './renderRelays';

/** What `<str-post>` fires when its Publish button is pressed */
export const POST_SUBMIT_EVENT = 'str-post-submit';

/**
 * `<str-render>` and `<str-compose-linked>`, loaded once, on first use; with what a post type
 * places wherever a post is drawn (a feed's card too, where no dashboard components are
 * registered): StrPost, StrDashboard, StrAggregate and the built-in fields
 */
let renderer: Promise<unknown> | undefined;
/**
 * The publish area's outbox part (Publish at, Save draft) and consent, loaded with the first form
 * (a post composed or edited), not where posts are only shown
 */
let outbox: typeof import('./postOutbox') | undefined;
let consent: typeof import('./postConsent') | undefined;
const loadOutbox = (): Promise<unknown> =>
  Promise.all([import('./postOutbox'), import('./postConsent')]).then(([parts, agreed]) => {
    outbox = parts;
    consent = agreed;
  });
const loadRenderer = (): Promise<unknown> =>
  (renderer ??= Promise.all([
    import('./renderElement'),
    import('./composeLinked'),
    import('./renderLoaders'),
    import('../builtInFields'),
  ]));

@customElement('str-post')
export class StrPost extends StrElement {
  static override styles = [...strStyles, postStyles, composeFormStyles];

  @property() mode: RenderMode = 'compose';
  /** A post type to load and draw (its manifest's address) */
  @property({ attribute: 'post-type' }) postType?: string;
  /** A post type as written (an envelope), drawn instead of loaded (#560, `bindManifest`) */
  @property({ attribute: false }) manifest?: unknown;
  /** How its Form / JSON switch shows the values (default: by field; `manifestFormJson`) */
  @property({ attribute: false }) jsonCodec?: JsonCodec;
  /** Its element id in the spec drawing it: posts from a published dashboard name it (#701) */
  @property({ attribute: false }) specId?: string;
  /** The page's context its form reads at `/host` (user, space, …); the mode is the post's own */
  @property({ attribute: false }) host?: HostState;
  /** In view mode, the post at this address (when nothing is placed inside) */
  @property() address?: string;
  /** In view mode, this event (instead of `address`); in edit mode, the event edited */
  @property({ attribute: false }) event?: SignedEvent;
  /** The `publishFormats` entry to publish (default: the first) */
  @property() format?: string;
  /**
   * The event the post replies to and its thread's root (`buildReplyTarget` of `@stufftr/posts`),
   * shown above the post (the `reply` part); `editable: true` lets the author edit it (Q21)
   */
  @property({ attribute: false }) replyTo?: PostReplyTo;
  /** The private space to publish to ('' for everyone; default: a private post's when replying) */
  @property() space?: string;
  /** Fields shown with their value, not editable (a preset's "Fixed") */
  @property({ type: Array, attribute: 'readonly-fields' }) readonlyFields?: string[];
  /** Tags added to every event published, `tagname:value` comma separated */
  @property({ attribute: 'extra-tags' }) extraTags?: string;
  /** An AI filled in parts of it (set by AI fill): published with the label of ADR-0029 */
  @property({ attribute: false }) aiDraft?: boolean;
  /** The d-tag of the addressable event published (default: the edited event's; else new) */
  @property({ attribute: 'd-tag' }) dTag?: string;
  /** The events' title instead of the title template's (set by `<str-wiki-slug>`) */
  @property({ attribute: false }) eventTitle?: string;
  /** Publishes the post's values instead of `publishPost` (as `<str-render>`'s `publisher`) */
  @property({ attribute: false }) publisher?: Publisher;
  /** Offer "Publish at": a timed post waits in the outbox */
  @property({ type: Boolean }) schedule = composerDefaults().schedule ?? false;
  /** When to publish (unix seconds; undefined: now), as "Publish at" sets it */
  @property({ attribute: false }) sendAt?: number;
  /** Offer "Save draft": the values saved in the browser outbox */
  @property({ type: Boolean }) drafts = composerDefaults().drafts ?? true;
  /** The draft the post was opened from: saving replaces it, publishing removes it */
  @property({ attribute: 'draft-id' }) draftId?: string;
  /** Offer "Upload later" at file fields: the post waits in the outbox until they're uploaded */
  @property({ type: Boolean, attribute: 'upload-later' }) uploadLater =
    composerDefaults().uploadLater ?? false;
  /** In view mode, the post's versions as the app has them (instead of loading `address`) */
  @property({ attribute: false }) events?: SignedEvent[];
  /** The version shown (default the newest), e.g. the one a wiki's resolver picked */
  @property({ attribute: false }) shown?: SignedEvent;
  /** Its values, when the app reads its kind itself (default read with the post type) */
  @property({ attribute: false }) values?: Record<string, unknown>;
  /**
   * In view mode, a page that isn't published yet as a field linking it takes it (a venue): "Add"
   * fills it in instead of a link (`composeLinked`)
   */
  @property({ attribute: false }) linkValue?: unknown;
  /** In view mode, a page only a private post tells of: `/host/event` is `private` (#727) */
  @property({ attribute: false }) isPrivate = false;
  /** In view mode, after the post: its comments and reactions */
  @property({ type: Boolean }) thread = false;
  /** In view mode, it may be edited here: an Edit button where its ⋯ menu has none */
  @property({ type: Boolean }) editable = false;
  // The card's, in view mode (<str-post-card>)
  /** Replies of the event: update comments among them are applied or suggested */
  @property({ attribute: false }) interactionEvents?: SignedEvent[];
  /** Editors whose update comments apply besides the author and the event's organizers */
  @property({ attribute: false }) trustedEditors?: string[];
  /** Linked events of a multi-event post (default: fetched) */
  @property({ attribute: false }) linkedEvents?: SignedEvent[];
  /** The raw data ("All data") on the card */
  @property({ type: Boolean, attribute: 'show-tags' }) showTags = false;
  /** The kind as a badge, and the raw data */
  @property({ type: Boolean, attribute: 'show-kind' }) showKind = false;
  /**
   * Parts left out (`card`, `author`, `menu`, `format`, … `POST_PARTS`); set by the page, it wins
   * over `/host/hideParts` and the manifest's own
   */
  @property({ type: Array, attribute: 'hide-parts' }) hideParts?: string[];
  @property({ attribute: false }) menuMessages?: Partial<PostMenuMessages>;
  /** In view mode, leaves out fields without a value (default on; Q13) */
  @property({ attribute: false }) hideEmpty = true;
  /**
   * Field ids not drawn here, in any mode (Q12, Q22): neither their view nor their input; still
   * published with their value (`values`, a preset's), still in its values
   */
  @property({ type: Array, attribute: 'hide-fields' }) hideFields?: string[];
  @property({ type: Array }) relays?: string[];
  /** `false`: relays its post type names aren't used (#705; `<str-render>`'s `manifestRelays`) */
  @property({ attribute: false }) manifestRelays?: boolean;
  // The post's contract: read by the loader and publishing, not by the element
  @property({ attribute: false }) rules?: unknown[];
  @property({ attribute: false }) output?: unknown;
  @property({ attribute: false }) publishFormats?: unknown[];
  @property({ attribute: false }) actions?: unknown[];
  @property({ type: Boolean }) linkManifest?: boolean;
  @property({ attribute: false }) lists?: unknown[];
  @property() listType?: string;
  @property({ attribute: false }) wikiConfig?: unknown;
  @property({ attribute: false }) constants?: unknown;
  @property({ attribute: false }) alt?: Template;
  @property({ attribute: false }) titleTemplate?: Template;
  @property({ attribute: false }) dTagTemplate?: Template;
  @property({ attribute: false }) fixedTags?: unknown[];
  @property({ attribute: false }) preview?: string[];
  @property({ attribute: false }) messages: Partial<PostMessages & PostCardMessages> = {};

  /**
   * Show above Publish what the values would publish that the NIPs don't define (#691 round 8):
   * for whoever writes the post type (the manifest creator's preview), off everywhere else
   */
  @property({ type: Boolean }) standards = false;
  /** Doesn't look for posts that may be the same one (#956); also on anything around it, e.g. `<body>` */
  @property({ type: Boolean, reflect: true, attribute: 'no-similar' }) noSimilar = false;
  /** Those warnings (set by `<str-render>` while `standards` is on) */
  @property({ attribute: false }) standardsWarnings: readonly EventStandardsIssue[] = [];
  /** A line above Publish saying what it will do (`editManifest`); the posts drawn inside show it */
  @property({ attribute: false }) publishNote?: string;
  @state() _status?: PostStatusDetail;
  @state() _type?: { spec: Spec; post?: NostrPostManifest; output?: ActionOutput };
  @state() _typeError?: string;
  /** The post type the edited event names, not found: drawn with its kind's (#691) */
  @state() _typeMissing?: string;
  _typeParent?: string; // One the post type extends, not found: it isn't composed (#748)
  _loadedType?: string;
  /** Counts `_loadType` calls: one whose ref comes after a newer call's drops it (#872) */
  _typeCalls = 0;
  /** The post shown by address: its type's body and its values */
  @state() _page?: PostPage | null;
  /** The author's consent choices (#598): steps that sign events, data settings */
  @state() _picked: Record<string, boolean> = {};
  /** The `<str-render>` drawing this post, whose value changes redraw the consent */
  _drawing?: Element;
  /** Others' suggested changes the viewer shows applied (update comment ids) */
  @state() _accepted: ReadonlySet<string> = new Set();
  /**
   * What the fields found beyond their values' checks, by field id (#560): errors refuse
   * publishing, warnings make Publish ask first
   */
  @state() _fieldIssues: ReadonlyMap<string, FieldIssues> = new Map();
  @state() _askingWarnings = false;
  /** Starts as JSON: to paste a post or a manifest, or load it from a file (#942) */
  @property({ type: Boolean, attribute: 'starts-as-json' }) startsAsJson = false;
  /** The Form / JSON switch (#560): values as JSON instead of the form */
  @state() _asJson = false;
  _jsonText?: string;
  _jsonProblem?: string;
  _jsonApplied?: boolean;
  _pageLoads = 0;

  get _m(): PostMessages {
    // The text an app gave the post that draws this one as its post type ("Suggest the changes")
    const given = drawnFor<StrPost>(this)?.messages;
    return { ...DEFAULT_POST_MESSAGES, ...given, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener(POST_STATUS_EVENT, this._onStatus);
    this.addEventListener(FIELD_ISSUES_EVENT, this._onIssues);
    // ▾'s "On Wi-Fi only" follows the photo field's checkbox (#721)
    window.addEventListener(UPLOAD_LATER_EVENT, this._onUploadLater);
    // The renderer (json-render's runtime) loads with the first post a page shows (Q15 on #698):
    // a page without posts loads none of it. `<str-render>` placed before then upgrades after
    void loadRenderer();
    if (this.mode !== 'view' && !outbox) void loadOutbox().then(() => this.requestUpdate());
    const root = this.getRootNode();
    this._drawing = root instanceof ShadowRoot ? root.host : undefined;
    this._drawing?.addEventListener('str-state-change', this._onValues);
    if (!this.hasUpdated && drawnFor<StrPost>(this)?.startsAsJson) this._asJson = true;
    // Back on the page: its manifest registered again
    if (this.manifest && this.hasUpdated) void bindManifest(this, this.manifest);
  }

  _onUploadLater = (): void => this.requestUpdate();

  override disconnectedCallback(): void {
    this.removeEventListener(POST_STATUS_EVENT, this._onStatus);
    this.removeEventListener(FIELD_ISSUES_EVENT, this._onIssues);
    window.removeEventListener(UPLOAD_LATER_EVENT, this._onUploadLater);
    this._drawing?.removeEventListener('str-state-change', this._onValues);
    // Its manifest's registration is the page's: taken back when it leaves (#705)
    unbindManifest(this);
    super.disconnectedCallback();
  }

  _onStatus = (event: Event): void => {
    if (event.target !== this) return;
    this._status = (event as CustomEvent<PostStatusDetail>).detail;
    if (this._status.state === 'published' || this._status.state === 'queued')
      outbox?.publishedFromDraft(this);
  };

  _onValues = (): void => {
    if (this.mode !== 'view') this.requestUpdate();
  };

  /** Starts again with these values (the composer's `restart`: AI fill, an opened draft) */
  restart(values: Record<string, unknown> = {}): void {
    outbox?.restartPost(this, values);
  }

  get _busy(): boolean {
    return this._status?.state === 'publishing';
  }

  /** What the status line says */
  _said(status: PostStatusDetail | undefined): string | undefined {
    if (status?.state === 'published') return status.message ?? this._m.published;
    if (status?.state === 'publishing') return status.message ?? this._m.publishing;
    if (status?.state === 'queued')
      return status.sendAt === undefined
        ? this._m.queued
        : this._m.scheduled(new Date(status.sendAt * 1000));
    return status?.message;
  }

  /** In view mode with an address or versions and nothing placed inside: the post's page */
  get _isPage(): boolean {
    return (
      this.mode === 'view' &&
      !!(this.address || this.events || this.event) &&
      this.children.length === 0
    );
  }

  /**
   * Composing with no post type, event or fields inside: a kind 1 note, the composer's default.
   * Never a `StrPost` a spec places (inside a `<str-render>`): its fields come as its children.
   */
  get _composesNote(): boolean {
    const root = this.getRootNode();
    const placed = root instanceof ShadowRoot && root.host.localName === 'str-render';
    return (
      !placed && this.mode !== 'view' && !this.postType && !this.event && this.children.length === 0
    );
  }

  override updated(changed: Map<string, unknown>): void {
    redrawInside(this, changed);
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('manifest')) void bindManifest(this, this.manifest);
    // An app's post type: the event is edited with it; one from a manifest edited before isn't (#691)
    if (changed.has('event') && (!this.postType || ownPostType(this))) void bindManifestEvent(this);
    if (
      this._isPage &&
      ['address', 'event', 'events', 'shown', 'values', 'postType', 'mode', 'relays'].some((name) =>
        changed.has(name)
      )
    ) {
      void this._loadPage();
      return;
    }
    if (changed.has('postType') || changed.has('event') || changed.has('mode'))
      void this._loadType();
    if (['values', 'event', '_type', 'mode'].some((name) => changed.has(name))) {
      const values = this._typeValues;
      this._typeState = values ? { post: values } : undefined;
    }
    if (['event', 'events', 'mode', 'host'].some((name) => changed.has(name)))
      this._hostTypeEvent();
  }

  /**
   * The post type to draw: `postType`; editing or composing from an `event`, its post type
   * (`loadEventPostType`: the one it names, else its kind's)
   */
  async _typeRef(): Promise<string | SignedEvent | undefined> {
    if (this.postType) return this.postType;
    if (this.mode === 'view') return undefined;
    if (this.event) return this.event;
    if (!this._composesNote) return undefined;
    return (await import('@stufftr/manifest/kindPostTypes')).kindPostType(1).id;
  }

  async _loadType(): Promise<void> {
    const call = ++this._typeCalls;
    const ref = await this._typeRef();
    if (call !== this._typeCalls) return;
    const wanted = typeof ref === 'string' ? ref : ref && `event:${ref.id}`;
    if (!ref || !wanted || wanted === this._loadedType) return;
    this._loadedType = wanted;
    this._type = undefined;
    this._typeError = undefined;
    this._typeMissing = undefined;
    const { loadEventPostType, loadManifestAt, missingParent } = await import(
      '@stufftr/render/byAddress'
    );
    const found =
      typeof ref === 'string'
        ? { loaded: await loadManifestAt(ref, this.relays).catch(() => undefined) }
        : await loadEventPostType(ref, this.relays).catch(() => undefined);
    if (this._loadedType !== wanted) return;
    const loaded = found?.loaded;
    this._typeParent = missingParent(loaded);
    if (loaded?.spec) this._type = { spec: loaded.spec, post: loaded.post, output: loaded.output };
    else this._typeError = this._m.typeNotLoaded;
    this._typeMissing = found && 'missing' in found ? found.missing : lostLink(ref, loaded);
  }

  /**
   * The values the post type is drawn with: given, else the event's: its kind's reader's (a wiki
   * page's infobox), else read with the post type (in view mode without what its text shows)
   */
  get _typeValues(): Record<string, unknown> | undefined {
    if (this.values) return this.values;
    const post = this._type?.post;
    if (!this.event || !post) return undefined;
    const read = readerForKind(this.event.kind)?.values?.(this.event, post);
    if (read) return read;
    return this.mode === 'view'
      ? viewValuesFromEvent(post, this.event)
      : valuesFromEvents(post, [this.event]);
  }

  /**
   * The state its `<str-render>` starts with: a new object only when the values do (a new `state`
   * is written into the post's scope, over what the author typed)
   */
  _typeState?: { post: Record<string, unknown> };
  /** Its `<str-render>`'s host: the mode, and the event's versions as the page */
  _typeHost: HostState = {};

  /** Its versions are the page (`/host/event`), also while editing one (review 6471350205) */
  _hostTypeEvent(): void {
    const event = this.event ? viewedEvent(this.events ?? [this.event], this.event) : undefined;
    this._typeHost = { ...this.host, mode: this.mode, ...(event ? { event } : {}) };
  }

  /** Loads the post (unless given) and its post type, then its view */
  async _loadPage(): Promise<void> {
    const load = ++this._pageLoads;
    this._page = undefined;
    const { loadPostPage } = await import('@stufftr/render/postPage');
    const input = pageInput(this);
    const page = await withEditedVersion(this, await loadPostPage(input), input);
    if (load !== this._pageLoads) return;
    this._page = page;
    tellLoaded(this, page);
  }

  /** What an edit on its card published (`takeEdit`), over the page shown meanwhile */
  _showEdited(): void {
    this.requestUpdate();
    const load = this._pageLoads;
    void withEditedVersion(this, this._page ?? null, pageInput(this)).then((page) => {
      if (page && load === this._pageLoads) this._page = page;
    });
  }

  /** A field's issues, by the frame they came through */
  _onIssues = (e: Event): void => {
    const frame = e
      .composedPath()
      .find((node) => node instanceof Element && node.localName === 'str-field-frame') as
      | (Element & { field?: { id: string } })
      | undefined;
    const id = frame?.field?.id;
    if (!id) return;
    const issues = issuesOf(e);
    const next = new Map(this._fieldIssues);
    if (issues.errors.length + issues.warnings.length > 0) next.set(id, issues);
    else next.delete(id);
    this._fieldIssues = next;
  };

  /** The fields' errors and warnings, all together */
  _found(kind: keyof FieldIssues): string[] {
    return [...this._fieldIssues.values()].flatMap((issues) => issues[kind]);
  }

  /** Publishes; with fields' warnings, asks first (`force`: asked) */
  _submit(force = false): void {
    const error = jsonNotInForm(this) ?? this._found('errors')[0];
    if (error) {
      this._status = { state: 'refused', message: error };
      return;
    }
    if (!force && this._found('warnings').length > 0) {
      this._askingWarnings = true;
      return;
    }
    this._askingWarnings = false;
    this.dispatchEvent(new CustomEvent(POST_SUBMIT_EVENT));
  }

  override render() {
    if (this._isPage) return renderPagePart(this);
    if (this.postType || (this.event && this.mode !== 'view') || this._composesNote)
      return renderTypePart(this);
    // The ⋯ menu in the post's top right corner, as in view mode (#691)
    const menu = this.mode === 'view' ? undefined : outbox?.renderComposeMenu(this);
    return html`<div class="post ${menu ? 'has-menu' : ''}" part="container">
      ${menu ? html`<div class="corner">${menu}</div>` : nothing}
      <slot ?hidden=${this._asJson}></slot>
      ${this._asJson && this.mode !== 'view' ? renderPostJson(this) : nothing}
      ${this.mode === 'view' ? nothing : this._publishPart()}
    </div>`;
  }

  _publishPart() {
    return renderPublishPart(this, outbox, consent);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post': StrPost;
  }
}
