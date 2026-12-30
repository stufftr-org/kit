/**
 * <str-lightbox>: photos and videos opened large on the dimmed page, one at a time, with previous
 * and next (buttons, arrow keys, swiping), "3 / 12", zoom, full screen and close (X, Escape, a
 * click beside the photo). `.slides` are what it shows;
 * `open(index)` opens it. Used by plugin-media's <str-media-gallery> and <str-media-view> (a post's
 * photos, e.g. an event's image); apps can use it for their own pictures.
 */

import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import type { StrIconName } from '../icons';
import { slideIndex } from '../slides';
import { icon } from './icon';
import { DEFAULT_LIGHTBOX_MESSAGES, type LightboxMessages } from './lightboxMessages';
import { lightboxStyles } from './lightboxStyles';
import { isLargest, type PhotoZoom, photoZoom } from './lightboxZoom';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_LIGHTBOX_MESSAGES, type LightboxMessages } from './lightboxMessages';

/** One photo or video of a lightbox */
export interface LightboxSlide {
  /** Its address, or what loads it, called each time the slide is shown */
  url: string | (() => Promise<string>);
  media: 'image' | 'video';
  alt?: string;
  /** A video's thumbnail */
  poster?: string;
  /** Shown under it, e.g. who posted it and a link to the post */
  caption?: TemplateResult | string;
}

/** Horizontal distance (px) a swipe needs to change the slide */
const SWIPE_PX = 40;

/** On the dimmed page, and on nothing that is shown there */
const isBeside = ({ target }: Event): boolean =>
  target instanceof Element && !target.closest('.frame, video, button, .count, figcaption');

@customElement('str-lightbox')
export class StrLightbox extends StrElement {
  static override styles = [...strStyles, lightboxStyles];

  @property({ attribute: false }) slides: LightboxSlide[] = [];
  @property({ attribute: false }) messages?: Partial<LightboxMessages>;

  /** The slide shown; undefined while closed */
  @state() _index?: number;
  /** The address of a slide that had to be loaded */
  @state() _loaded?: string;
  @state() _failed = false;
  @state() _scale = 1;
  @query('dialog') _dialog?: HTMLDialogElement;
  /** What fills the screen: browsers refuse a dialog */
  @query('.slide') _slide?: HTMLElement;
  @query('img') _photo?: HTMLImageElement | null;
  _zoom?: PhotoZoom;
  _zoomed?: HTMLImageElement;
  _touchX?: number;
  /** The press began beside the photo: dragging the photo there doesn't close */
  _isPressBeside = false;

  get _m(): LightboxMessages {
    return { ...DEFAULT_LIGHTBOX_MESSAGES, ...this.messages };
  }

  /** Opens the slide at `index` */
  async open(index = 0): Promise<void> {
    this._show(slideIndex(index, 0, this.slides.length));
    await this.updateComplete;
    if (!this._dialog?.open) this._dialog?.showModal();
  }

  close(): void {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    this._dialog?.close();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopZoom();
  }

  override updated(changed: PropertyValues): void {
    super.updated(changed);
    const photo = this._photo ?? undefined;
    if (photo === this._zoomed) return;
    this._stopZoom();
    this._zoomed = photo;
    if (photo && this.isConnected) this._zoom = photoZoom(photo);
  }

  _stopZoom(): void {
    this._zoom?.destroy();
    this._zoom = undefined;
    this._zoomed = undefined;
  }

  _show(index: number | undefined): void {
    this._index = index;
    this._loaded = undefined;
    this._failed = false;
    this._scale = 1;
    const url = index === undefined ? undefined : this.slides[index]?.url;
    if (typeof url === 'function') void this._load(url);
  }

  async _load(load: () => Promise<string>): Promise<void> {
    const index = this._index;
    const url = await load().catch(() => undefined);
    if (index !== this._index) return;
    this._loaded = url;
    this._failed = !url;
  }

  _go(step: number): void {
    if (this._index !== undefined && this.slides.length > 1)
      this._show(slideIndex(this._index, step, this.slides.length));
  }

  _onKey(e: KeyboardEvent): void {
    const does: Record<string, () => void> = {
      ArrowRight: () => this._go(1),
      ArrowLeft: () => this._go(-1),
      '+': () => this._zoom?.zoomIn(),
      '-': () => this._zoom?.zoomOut(),
    };
    const action = does[e.key];
    if (!action || e.ctrlKey || e.metaKey) return;
    action();
    e.preventDefault();
  }

  /** One finger on a photo that isn't zoomed swipes; two pinch, and one moves a zoomed photo */
  _onTouchStart(e: TouchEvent): void {
    this._touchX = e.touches.length === 1 && this._scale <= 1 ? e.touches[0]?.clientX : undefined;
  }

  _onTouchEnd(e: TouchEvent): void {
    const start = this._touchX;
    const end = e.changedTouches[0]?.clientX;
    this._touchX = undefined;
    if (start === undefined || end === undefined || Math.abs(end - start) < SWIPE_PX) return;
    this._go(end < start ? 1 : -1);
  }

  _onClick(e: MouseEvent): void {
    if (this._isPressBeside && isBeside(e)) this.close();
    this._isPressBeside = false;
  }

  _fullScreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void this._slide?.requestFullscreen().catch(() => undefined);
  }

  _renderSlide(slide: LightboxSlide) {
    const src = typeof slide.url === 'string' ? slide.url : this._loaded;
    if (this._failed) return html`<p role="alert">${this._m.failed}</p>`;
    if (!src) return html`<p role="status">${this._m.loading}</p>`;
    // A new element for each slide: the zoom of the last one goes with it
    return keyed(
      this._index,
      slide.media === 'video'
        ? html`<video part="media" src=${src} poster=${slide.poster ?? nothing} controls autoplay playsinline></video>`
        : html`<div class="frame">
            <img
              part="media"
              src=${src}
              alt=${slide.alt ?? ''}
              referrerpolicy="no-referrer"
              @click=${(e: MouseEvent) => this._zoom?.click(e)}
              @panzoomchange=${(e: CustomEvent<{ scale: number }>) => {
                this._scale = e.detail.scale;
              }}
              @error=${() => {
                this._failed = true;
              }}
            />
          </div>`
    );
  }

  _button(name: StrIconName, label: string, run: () => void, isOff = false) {
    return html`<button
      type="button"
      class="str-icon-button"
      part="button"
      title=${label}
      aria-label=${label}
      ?disabled=${isOff}
      ?autofocus=${name === 'close'}
      @click=${run}
    >
      ${icon(name)}
    </button>`;
  }

  _tools(slide: LightboxSlide) {
    const m = this._m;
    const count = this.slides.length;
    return html`<div class="tools">
      ${count > 1 ? html`<span class="count">${m.position((this._index ?? 0) + 1, count)}</span>` : nothing}
      ${
        slide.media === 'image'
          ? html`${this._button('zoomOut', m.zoomOut, () => this._zoom?.zoomOut(), this._scale <= 1)}
            ${this._button('zoomIn', m.zoomIn, () => this._zoom?.zoomIn(), isLargest(this._scale))}`
          : nothing
      }
      ${
        // Not on iPhones, nor in frames that don't allow it
        document.fullscreenEnabled
          ? this._button('fullScreen', m.fullScreen, () => this._fullScreen())
          : nothing
      }
      ${this._button('close', m.close, () => this.close())}
    </div>`;
  }

  _figure(slide: LightboxSlide) {
    const m = this._m;
    return html`<figure class="slide">
      ${this._tools(slide)}
      <div class="stage">${this._renderSlide(slide)}</div>
      ${
        this.slides.length > 1
          ? html`<button type="button" class="nav prev str-icon-button" part="button" aria-label=${m.previous} @click=${() => this._go(-1)}>‹</button>
            <button type="button" class="nav next str-icon-button" part="button" aria-label=${m.next} @click=${() => this._go(1)}>›</button>`
          : nothing
      }
      ${
        slide.alt || slide.caption
          ? html`<figcaption>
              ${slide.alt ? html`<div class="alt">${slide.alt}</div>` : nothing}
              ${slide.caption ?? nothing}
            </figcaption>`
          : nothing
      }
    </figure>`;
  }

  override render() {
    const slide = this._index === undefined ? undefined : this.slides[this._index];
    return html`<dialog
      part="dialog"
      aria-label=${this._m.label}
      @close=${() => this._show(undefined)}
      @keydown=${(e: KeyboardEvent) => this._onKey(e)}
      @wheel=${(e: WheelEvent) => this._zoom?.wheel(e)}
      @pointerdown=${(e: PointerEvent) => {
        this._isPressBeside = isBeside(e);
      }}
      @click=${(e: MouseEvent) => this._onClick(e)}
      @touchstart=${(e: TouchEvent) => this._onTouchStart(e)}
      @touchend=${(e: TouchEvent) => this._onTouchEnd(e)}
    >
      ${slide ? this._figure(slide) : nothing}
    </dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-lightbox': StrLightbox;
  }
}
