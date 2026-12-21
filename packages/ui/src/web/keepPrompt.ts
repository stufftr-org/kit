/**
 * <str-keep-prompt>: asks the user before a value is first kept outside this device (#713, Q28),
 * saying where it goes and who can read it (a community by its group: "members of <group> will see
 * this"), with "Keep it there" and "Only on this device"; and, when sync became active, whether
 * values kept here meanwhile move. Before "Use for all apps" it also says what each shared setting
 * written holds. It shows `.question` (plain data) and fires `str-keep-answer` with the answer
 * (`target`, `device`, or none: closed), then clears it; removed while asking, it answers none.
 * The page's prompt is wired to it elsewhere (`ensureKeepPrompt` of `@stufftr/local/web/keep`).
 * Built on `<str-confirm-dialog>`; `.messages` (`KeepPromptMessages`) overrides its text.
 */

import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import './confirmDialog';
import {
  DEFAULT_KEEP_PROMPT_MESSAGES,
  type KeepPromptMessages,
  type KeepPromptReach,
} from './keepPromptMessages';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export {
  DEFAULT_KEEP_PROMPT_MESSAGES,
  type KeepPromptMessages,
  type KeepPromptReach,
} from './keepPromptMessages';

/** The question: keeping a value there for the first time, or moving values kept here */
export type KeepPromptQuestion =
  | {
      kind: 'consent';
      reach: KeepPromptReach;
      /** Whom it shares with: a community's group */
      group?: string;
      /** What it is, for the user (e.g. "Your theme") */
      label?: string;
      /** The shared settings it writes, each with what it holds */
      settings?: readonly { description: string }[];
    }
  | { kind: 'move'; reach: KeepPromptReach; count: number };

/** `target`: keep it there (or move it); `device`: on this device only */
export type KeepPromptAnswer = 'target' | 'device';

/** The question's text: its heading, message and the two answers */
export function keepQuestionText(question: KeepPromptQuestion, m: KeepPromptMessages) {
  if (question.kind === 'move') {
    return {
      heading: m.moveHeading,
      message: m.move(question.count),
      there: m.moveConfirm,
      here: m.keepHere,
    };
  }
  const where = m.where[question.reach](question.label ?? m.something, question.group);
  const settings = question.settings?.map((setting) => setting.description) ?? [];
  return {
    heading: m.heading,
    message: settings.length > 0 ? `${where} ${m.settings(settings)}` : where,
    there: m.keepThere,
    here: m.keepHere,
  };
}

@customElement('str-keep-prompt')
export class StrKeepPrompt extends StrElement {
  static override styles = [...strStyles];

  @property({ attribute: false }) messages?: Partial<KeepPromptMessages>;
  /** The question shown; none: nothing shown */
  @property({ attribute: false }) question?: KeepPromptQuestion;

  get _m(): KeepPromptMessages {
    return { ...DEFAULT_KEEP_PROMPT_MESSAGES, ...this.messages };
  }

  override disconnectedCallback(): void {
    if (this.question) this._answer(undefined);
    super.disconnectedCallback();
  }

  _answer(answer: KeepPromptAnswer | undefined): void {
    this.question = undefined;
    this.dispatchEvent(
      new CustomEvent('str-keep-answer', { detail: { answer }, bubbles: true, composed: true })
    );
  }

  override render() {
    const question = this.question;
    if (!question) return nothing;
    const text = keepQuestionText(question, this._m);
    return html`<str-confirm-dialog
      exportparts="dialog, header, content, actions, button, primary"
      .open=${true}
      heading=${text.heading}
      message=${text.message}
      confirm-label=${text.there}
      cancel-label=${text.here}
      @str-confirm=${() => this._answer('target')}
      @str-cancel=${(e: CustomEvent<{ button?: boolean }>) =>
        // "Only on this device" keeps the choice; Close or Escape answers nothing: kept on this
        // device for now, asked again later (Q30 on #713)
        this._answer(e.detail?.button ? 'device' : undefined)}
    ></str-confirm-dialog>`;
  }
}

declare global {
  interface HTMLElementEventMap {
    'str-keep-answer': CustomEvent<{ answer?: KeepPromptAnswer }>;
  }
  interface HTMLElementTagNameMap {
    'str-keep-prompt': StrKeepPrompt;
  }
}
