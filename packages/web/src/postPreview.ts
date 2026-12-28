/**
 * <str-post-preview>: one post in the box it is given (#801). Its values stand in the order of
 * `postPreview` (`@stufftr/render`), and what doesn't fit is left out whole; only long text is
 * shortened. Its first picture is at the top of a tall box and at the side of a wide one, with
 * how many more there are; a box too low for a picture has none. Fires `str-open` when pressed.
 * Parts: `card`, `media`.
 */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import type { Envelope } from '@stufftr/manifest/envelope';
import { isPostType, manifestOfEvent } from '@stufftr/manifest/envelopeNostr';
import { mediaShownAs } from '@stufftr/plugin-media';
import { withUpdates } from '@stufftr/posts';
import { loadShownUrl, shownUrl } from '@stufftr/posts/browser';
import type { PostPreview, PreviewValue } from '@stufftr/render/postPreview';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { until } from 'lit/directives/until.js';
import { draftOf } from './feedDrafts';
import { drawnEnvelope, type FeedThreadContext } from './feedThread';
import { DEFAULT_MANIFEST_CARD_MESSAGES } from './manifestCardMessages';
import { DEFAULT_POST_DRAFT_MESSAGES } from './postDraftMessages';
import { DEFAULT_POST_PREVIEW_MESSAGES, type PostPreviewMessages } from './postPreviewMessages';
import { previewStyles } from './postPreviewStyles';
import type { SignedEvent } from './signer';

/** Loads the renderer's part only once a list shows previews */
const loadPage = () =>
  Promise.all([import('@stufftr/render/postPage'), import('@stufftr/render/postPreview')]);

/** A manifest's own post: its name, what it is and its description */
const manifestPreview = (manifest: Envelope): PostPreview => {
  const { name, description } = manifest.metadata ?? {};
  const m = DEFAULT_MANIFEST_CARD_MESSAGES;
  return {
    media: [],
    values: [
      { id: 'name', text: name || manifest.id || m.untitled, long: false },
      { id: 'type', text: isPostType(manifest) ? m.postType : m.page, long: false },
      ...(description ? [{ id: 'description', text: description, long: true }] : []),
    ],
  };
};

/** Short values share a line; the first, the title, and long ones have one of their own */
export function previewLines(values: readonly PreviewValue[]): PreviewValue[][] {
  const lines: PreviewValue[][] = [];
  let shared: PreviewValue[] | undefined;
  for (const [i, value] of values.entries()) {
    if (shared && !value.long) shared.push(value);
    else {
      const line = [value];
      lines.push(line);
      shared = i === 0 || value.long ? undefined : line;
    }
  }
  return lines;
}

@customElement('str-post-preview')
export class StrPostPreview extends StrElement {
  static override styles = [...strStyles, previewStyles];

  @property({ attribute: false }) event?: SignedEvent;
  /** Its replies: update comments among them are applied */
  @property({ attribute: false }) comments?: readonly DisplayableEvent[];
  @property({ attribute: false }) ctx?: FeedThreadContext;
  /** When it is, said before its title instead of its dates */
  @property({ attribute: false }) time?: string;
  @property({ attribute: false }) messages?: Partial<PostPreviewMessages>;
  @state() _preview?: PostPreview;
  /** Pictures that couldn't be loaded */
  @state() _failed: ReadonlySet<string> = new Set();
  _loads = 0;
  _loadedOf = '';
  _resizes?: ResizeObserver;

  get _m(): PostPreviewMessages {
    return { ...DEFAULT_POST_PREVIEW_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver === 'undefined') return;
    this._resizes = new ResizeObserver(() => this._fitText());
    this._resizes.observe(this);
  }

  override disconnectedCallback(): void {
    this._resizes?.disconnect();
    super.disconnectedCallback();
  }

  /** Loads again only for another post, comment or post type: a feed draws often */
  override willUpdate(): void {
    const { event, comments = [], ctx } = this;
    const drawn = event && ctx && drawnEnvelope(event, ctx);
    const of = [
      event?.id,
      this.time !== undefined,
      ctx?.postType,
      drawn?.id,
      ...comments.map(({ id }) => id),
    ].join();
    if (of === this._loadedOf) return;
    this._loadedOf = of;
    void this._load();
  }

  async _load(): Promise<void> {
    const load = ++this._loads;
    const { event, ctx, comments } = this;
    if (!event) return;
    const manifest = manifestOfEvent(event);
    if (manifest) {
      this._preview = manifestPreview(manifest);
      return;
    }
    const [{ loadPostPage }, { postPreview }] = await loadPage();
    const written = ctx && drawnEnvelope(event, ctx);
    const postType = ctx?.postType ?? written?.id;
    const relays = ctx?.relays;
    const input = { ...(postType ? { postType } : {}), ...(relays ? { relays } : {}) };
    const page = await loadPostPage({ ...input, events: [event] }).catch(() => null);
    const post = page?.post;
    if (load !== this._loads || !page || !post) return;
    const shown = withUpdates(event, post, comments, ctx?.trustedEditors);
    const now = shown === event ? page : await loadPostPage({ ...input, events: [shown] });
    if (load !== this._loads || !now) return;
    const dates = post.fields.filter(({ type }) => this.time !== undefined && type === 'date');
    const hidden = new Set([...(ctx?.excludeFields ?? []), ...dates.map(({ id }) => id)]);
    const preview = postPreview(post, now.view.values);
    this._preview = { ...preview, values: preview.values.filter(({ id }) => !hidden.has(id)) };
  }

  override updated(): void {
    this._fitText();
  }

  /** Long text gets the whole lines the other values leave, at least one */
  _fitText(): void {
    const text = this.renderRoot.querySelector<HTMLElement>('.text');
    if (!text) return;
    const line = Number.parseFloat(getComputedStyle(text).lineHeight) || 20;
    const room = Math.floor((text.clientHeight + 1) / line);
    const lines = [...text.children] as HTMLElement[];
    const longs = lines.filter((el) => el.classList.contains('long'));
    let free = Math.max(0, room - lines.length);
    for (const el of longs) {
      el.style.setProperty('--lines', String(1 + free));
      free -= Math.min(free, Math.round(el.scrollHeight / line) - 1);
    }
  }

  _picture(urls: readonly string[]) {
    const [url] = urls;
    if (!url) return nothing;
    const src = shownUrl(url) ?? until(loadShownUrl(url, this.event?.pubkey), nothing);
    return html`<div class="picture">
      <img part="media" src=${src} alt="" loading="lazy" referrerpolicy="no-referrer"
        @error=${() => (this._failed = new Set([...this._failed, url]))} />
      ${urls.length > 1 ? html`<span class="str-badge more">${this._m.more(urls.length - 1)}</span>` : nothing}
    </div>`;
  }

  override render() {
    const { event, _preview: preview } = this;
    if (!event) return nothing;
    const pictures = (preview?.media ?? []).filter(
      (url) => mediaShownAs(url) === 'image' && !this._failed.has(url)
    );
    const [title, ...lines] = previewLines(preview?.values ?? []);
    const by = [
      draftOf(event) ? DEFAULT_POST_DRAFT_MESSAGES.draft : this.ctx?.displayName(event.pubkey),
      this.time === undefined ? this._m.date(new Date(event.created_at * 1000)) : undefined,
    ];
    const open = () => this.dispatchEvent(new CustomEvent('str-open'));
    return html`<article class="str-card box" part="card" aria-busy=${preview ? 'false' : 'true'}>
      ${this._picture(pictures)}
      <div class="text">
        <button type="button" class="title ${title?.[0]?.long ? 'long' : ''}" @click=${open}>${this.time ? `${this.time} · ` : ''}${title?.[0]?.text ?? this._m.untitled}</button>
        ${lines.map((line) => html`<span class=${line[0]?.long ? 'long' : ''}>${line.map(({ text }) => text).join(' · ')}</span>`)}
        <span class="by">${by.filter(Boolean).join(' · ')}</span>
      </div>
    </article>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-preview': StrPostPreview;
  }
}
