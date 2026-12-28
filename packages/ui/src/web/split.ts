/**
 * <str-split>: two panes with a bar between them that the user drags (or moves with the arrow
 * keys) to resize them. Slots: `start`, `end`. `orientation="vertical"` puts them above each
 * other. Sizes are CSS lengths or percentages. Fires `str-resize` (detail `{ start, end }`, px)
 * after the user resized, `str-collapse` (detail `{ collapsed }`: `start`, `end` or `''`) after they
 * collapsed or opened a pane (`collapsible`). Parts: `container`, `bar`, `start`, `end`.
 */

import { css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { igniteScope } from './ignite/scope';
import { libraryTexts } from './ignite/texts';
import { SPLIT_TEXT_KEYS, type SplitMessages } from './splitMessages';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_SPLIT_MESSAGES, type SplitMessages } from './splitMessages';

@customElement('str-split')
export class StrSplit extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        min-width: 0;
      }
      /* As high as the screen, or as an app says; what fills a pane (a chat) takes its height */
      :host([fill]) {
        --str-pane-height: 100%;
        height: var(--str-fill-height, 100dvh);
      }
      /* Things stand below each other at their own height, not shared out by the library */
      :host([fill]) ::slotted(*) {
        flex: 0 1 auto;
        height: auto;
        min-height: auto;
      }
      igc-splitter {
        height: 100%;
      }
      /* Room for labels and focus rings at the edge; text in the panes can be selected */
      igc-splitter::part(start-pane),
      igc-splitter::part(end-pane),
      .plain > div {
        padding: var(--str-space-2);
        box-sizing: border-box;
        user-select: text;
      }
      /* Several things in a pane stand below each other */
      igc-splitter::part(start-pane),
      igc-splitter::part(end-pane),
      .plain > div {
        flex-direction: column;
        gap: var(--str-space-4);
      }
      /* As high as the panes, also where the page gives no height */
      igc-splitter[orientation='horizontal']::part(splitter-bar) {
        height: auto;
        align-self: stretch;
      }
      /*
       * Where it can be dragged: the browser never takes a drag on the bar for scrolling, also
       * right after a flick (its touchstart can't be cancelled then), and a touch area of 24px
       * around the thin bar (WCAG 2.5.8), the bar drawn as before (#691)
       */
      :host(:not([fixed])) igc-splitter::part(splitter-bar) {
        position: relative;
        touch-action: none;
      }
      :host(:not([fixed])) igc-splitter::part(splitter-bar)::before {
        content: '';
        position: absolute;
        z-index: 1;
        inset-block: 0;
        inset-inline: calc((100% - var(--str-space) * 6) / 2);
      }
      :host(:not([fixed])[orientation='vertical']) igc-splitter::part(splitter-bar)::before {
        inset-inline: 0;
        inset-block: calc((100% - var(--str-space) * 6) / 2);
      }
      /* Until the library has loaded: the panes side by side, without the bar */
      .plain {
        display: flex;
        gap: var(--str-space-2);
        height: 100%;
      }
      .plain.vertical {
        flex-direction: column;
      }
      .plain > div {
        flex: 1;
        min-width: 0;
        overflow: auto;
      }
    `,
  ];

  @property({ reflect: true }) orientation: 'horizontal' | 'vertical' = 'horizontal';
  @property({ attribute: 'start-size' }) startSize?: string;
  @property({ attribute: 'end-size' }) endSize?: string;
  @property({ attribute: 'start-min' }) startMin?: string;
  @property({ attribute: 'end-min' }) endMin?: string;
  @property({ attribute: 'start-max' }) startMax?: string;
  @property({ attribute: 'end-max' }) endMax?: string;
  /** As high as the screen (`--str-fill-height`: as an app says instead): each pane scrolls by itself */
  @property({ type: Boolean, reflect: true }) fill = false;
  /** The user can't resize the panes */
  @property({ type: Boolean, reflect: true }) fixed = false;
  /** Buttons on the bar collapse a pane */
  @property({ type: Boolean }) collapsible = false;
  /** The collapsed pane: `start` or `end` */
  @property() collapsed: 'start' | 'end' | '' = '';
  @property({ attribute: false }) messages?: Partial<SplitMessages>;

  _scope = igniteScope(this, 'split');

  _onResize(e: CustomEvent<{ startPanelSize: number; endPanelSize: number }>): void {
    e.stopPropagation();
    const { startPanelSize: start, endPanelSize: end } = e.detail;
    this.dispatchEvent(new CustomEvent('str-resize', { detail: { start, end } }));
  }

  _onLayout(e: CustomEvent<{ startCollapsed: boolean; endCollapsed: boolean }>): void {
    e.stopPropagation();
    const collapsed = e.detail.startCollapsed ? 'start' : e.detail.endCollapsed ? 'end' : '';
    if (collapsed === this.collapsed) return;
    this.collapsed = collapsed;
    this.dispatchEvent(new CustomEvent('str-collapse', { detail: { collapsed } }));
  }

  override render() {
    if (!this._scope.ready) {
      return html`<div class="plain ${this.orientation}" part="container">
        <div part="start"><slot name="start"></slot></div>
        <div part="end"><slot name="end"></slot></div>
      </div>`;
    }
    return this._scope.render(html`<igc-splitter
      exportparts="base: container, splitter-bar: bar, start-pane: start, end-pane: end"
      orientation=${this.orientation}
      start-size=${ifDefined(this.startSize)}
      end-size=${ifDefined(this.endSize)}
      start-min-size=${ifDefined(this.startMin)}
      end-min-size=${ifDefined(this.endMin)}
      start-max-size=${ifDefined(this.startMax)}
      end-max-size=${ifDefined(this.endMax)}
      ?disable-resize=${this.fixed}
      ?disable-collapse=${!this.collapsible}
      .startCollapsed=${this.collapsed === 'start'}
      .endCollapsed=${this.collapsed === 'end'}
      .resourceStrings=${libraryTexts(SPLIT_TEXT_KEYS, this.messages)}
      @igcResizeEnd=${this._onResize}
      @igcLayoutChanged=${this._onLayout}
    >
      <slot name="start" slot="start"></slot>
      <slot name="end" slot="end"></slot>
    </igc-splitter>`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-split': StrSplit;
  }
}
