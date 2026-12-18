/**
 * <str-tabs>: one of several panels, chosen by its tab. `tabs` is the list (`{ id, label, icon?,
 * disabled? }`); each panel's content is the children with that id as their `slot`. `selected` is
 * the shown tab's id (default the first). Fires `str-select` (detail `{ selected }`) when the user
 * chose a tab. `align`: where the tabs are in their row. Parts: `header`, `tab`, `content`.
 */

import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { iconOrText } from './icon';
import { igniteScope } from './ignite/scope';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export interface TabItem {
  id: string;
  label: string;
  /** An icon's name (`strIcons`) or an emoji */
  icon?: string;
  disabled?: boolean;
}

@customElement('str-tabs')
export class StrTabs extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        min-width: 0;
      }
      /* Room between the tabs and a panel, for labels and focus rings */
      igc-tab::part(tab-body) {
        padding-block-start: var(--str-space-2);
      }
    `,
  ];

  @property({ type: Array }) tabs: readonly TabItem[] = [];
  @property() selected = '';
  @property() align: 'start' | 'center' | 'end' | 'justify' = 'start';

  _scope = igniteScope(this, 'tabs');

  /** The shown tab: the chosen one if there is one, else the first that can be chosen */
  _shown(): string {
    const known = this.tabs.find((tab) => tab.id === this.selected);
    return (known ?? this.tabs.find((tab) => !tab.disabled))?.id ?? '';
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('tabs') || changed.has('selected')) this.selected = this._shown();
  }

  _onChange(e: CustomEvent<{ id: string }>): void {
    if ((e.target as Element).localName !== 'igc-tabs') return;
    e.stopPropagation();
    const selected = e.detail.id;
    if (!selected || selected === this.selected) return;
    this.selected = selected;
    this.dispatchEvent(new CustomEvent('str-select', { detail: { selected } }));
  }

  override render() {
    // Until the library has loaded: the shown panel
    if (!this._scope.ready) return html`<slot name=${this.selected}></slot>`;
    return this._scope.render(html`<igc-tabs
      exportparts="header: header"
      alignment=${this.align}
      @igcChange=${this._onChange}
    >
      ${repeat(
        this.tabs,
        (tab) => tab.id,
        (tab) => html`<igc-tab
          id=${tab.id}
          exportparts="tab-header: tab, tab-body: content"
          label=${tab.label}
          .selected=${tab.id === this.selected}
          ?disabled=${tab.disabled}
        >
          ${tab.icon ? html`<span slot="prefix">${iconOrText(tab.icon)}</span>` : nothing}
          <slot name=${tab.id}></slot>
        </igc-tab>`
      )}
    </igc-tabs>`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-tabs': StrTabs;
  }
}
