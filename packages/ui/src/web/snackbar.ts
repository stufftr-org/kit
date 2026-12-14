/**
 * <str-snackbar>: a transient status bar at the bottom of the screen with an optional action
 * button (e.g. "Undo") and auto-dismiss timer that pauses while hovered or focused.
 * Fires `action` when the action is triggered (click or ⌘Z/Ctrl+Z with `undo-shortcut`), and
 * `dismiss` when it closes on timeout. Parts: `container`, `button`.
 */

import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { DEFAULT_SNACKBAR_MESSAGES, type SnackbarMessages } from './snackbarMessages';
import { snackbarStyles } from './snackbarStyles';
import { StrElement } from './strElement';
import { strStyles } from './styles';

const DEFAULT_DURATION_MS = 7_000;
const RESUME_MIN_MS = 1_500;

export const isEditableTarget = (target: unknown): boolean => {
  if (!target || typeof target !== 'object') return false;
  const el = target as { isContentEditable?: boolean; tagName?: string };
  return (
    Boolean(el.isContentEditable) ||
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT'
  );
};

export const isUndoShortcutKey = (e: {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}): boolean =>
  Boolean((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z');

export const remainingAfterPause = (remaining: number, elapsed: number): number =>
  Math.max(RESUME_MIN_MS, remaining - elapsed);

@customElement('str-snackbar')
export class StrSnackbar extends StrElement {
  static override styles = [...strStyles, snackbarStyles];

  @property({ type: Boolean, reflect: true }) open = false;
  @property() message = '';
  @property() action = '';
  /** Auto-dismiss delay in milliseconds; 0 disables auto-dismiss */
  @property({ type: Number }) duration = DEFAULT_DURATION_MS;
  /** When true, ⌘Z / Ctrl+Z while open triggers the action (unless focused in a text input) */
  @property({ type: Boolean, attribute: 'undo-shortcut' }) undoShortcut = false;
  @property({ attribute: false }) messages?: Partial<SnackbarMessages>;

  _timer?: ReturnType<typeof setTimeout>;
  _startedAt = 0;
  _remaining = 0;
  _paused = false;

  get _m(): SnackbarMessages {
    return { ...DEFAULT_SNACKBAR_MESSAGES, ...this.messages };
  }

  _onKeyDown = (e: KeyboardEvent): void => {
    if (!this.open || !this.undoShortcut || !this.action) return;
    if (!isUndoShortcutKey(e)) return;
    if (isEditableTarget(e.composedPath()[0] ?? e.target)) return;
    e.preventDefault();
    this._triggerAction();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this._onKeyDown);
  }

  override disconnectedCallback(): void {
    window.removeEventListener('keydown', this._onKeyDown);
    this._clearTimer();
    super.disconnectedCallback();
  }

  override updated(changed: PropertyValues<this>): void {
    if (changed.has('open') || (this.open && (changed.has('message') || changed.has('duration')))) {
      if (this.open) this._startTimer(this.duration);
      else this._clearTimer();
    }
  }

  _clearTimer(): void {
    if (this._timer !== undefined) {
      clearTimeout(this._timer);
      this._timer = undefined;
    }
    this._paused = false;
  }

  _startTimer(ms: number): void {
    this._clearTimer();
    if (ms <= 0) return;
    this._remaining = ms;
    this._startedAt = Date.now();
    this._timer = setTimeout(() => this._timeout(), ms);
  }

  _pause(): void {
    if (this._paused || this._timer === undefined) return;
    clearTimeout(this._timer);
    this._timer = undefined;
    this._remaining = remainingAfterPause(this._remaining, Date.now() - this._startedAt);
    this._paused = true;
  }

  _resume(): void {
    if (!this._paused || !this.open) return;
    this._paused = false;
    this._startTimer(this._remaining);
  }

  _timeout(): void {
    this._clearTimer();
    this.open = false;
    this.dispatchEvent(new CustomEvent('dismiss', { detail: { reason: 'timeout' } }));
  }

  _triggerAction(): void {
    this._clearTimer();
    this.open = false;
    this.dispatchEvent(new CustomEvent('action'));
  }

  override render() {
    if (!this.open || !this.message) return nothing;
    return html`<div
      class="str-snackbar"
      part="container"
      role="status"
      aria-live="polite"
      @mouseenter=${() => this._pause()}
      @mouseleave=${() => this._resume()}
      @focusin=${() => this._pause()}
      @focusout=${() => this._resume()}
    >
      <span>${this.message}</span>
      ${
        this.action
          ? html`<button
              type="button"
              class="str-button str-small"
              part="button"
              @click=${() => this._triggerAction()}
            >
              ${this.action}
            </button>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-snackbar': StrSnackbar;
  }
}
