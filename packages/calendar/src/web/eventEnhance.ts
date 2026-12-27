/**
 * <str-event-enhance> (#509): "Enhance with AI" on a calendar event's card, where the card is
 * `editable` and the app has AI fill (`@stufftr/ai/web`): opens the card's editor with AI fill
 * over it. The event's author publishes a new version, anyone else suggests the changes (an update
 * comment). Parts: `chip`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { hasComposerItem } from '@stufftr/web';
import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { DEFAULT_EVENT_ENHANCE_MESSAGES, type EventEnhanceMessages } from './calendarMessages';

const AI_FILL = 'ai-fill';

/** The card the button is on (`<str-post-card>`) */
interface EditableCard extends Element {
  editable: boolean;
  openEditor(item?: string, properties?: object): Promise<boolean>;
}

@customElement('str-event-enhance')
export class StrEventEnhance extends StrElement {
  static override styles = [...strStyles];

  @property({ attribute: false }) messages?: Partial<EventEnhanceMessages>;

  get _card(): EditableCard | undefined {
    const root = this.getRootNode();
    const host = root instanceof ShadowRoot ? root.host : undefined;
    return host?.localName === 'str-post-card' ? (host as EditableCard) : undefined;
  }

  override render() {
    const card = this._card;
    if (!card?.editable || !hasComposerItem(AI_FILL)) return nothing;
    const text = { ...DEFAULT_EVENT_ENHANCE_MESSAGES, ...this.messages };
    return html`<button
      type="button"
      class="str-chip"
      part="chip"
      @click=${() => void card.openEditor(AI_FILL, { improve: true })}
    >
      ${text.enhance}
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-event-enhance': StrEventEnhance;
  }
}
