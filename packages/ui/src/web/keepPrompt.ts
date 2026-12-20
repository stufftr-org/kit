/**
 * <str-keep-prompt>: asks the user before a value is first kept outside this device (#713, Q28),
 * saying where it goes and who can read it (a community by its group: "members of <group> will see
 * this"), with "Keep it there" and "Only on this device"; and,
 * when sync became active, whether values kept here meanwhile move. Before "Use for all apps" it
 * also says what each shared setting written holds (their registered descriptions). Registers itself as the page's
 * prompt (`setKeepPrompt`) while connected; one question at a time. `ensureKeepPrompt()` adds one
 * to the page when none is registered (components that keep something call it). Built on
 * `<str-confirm-dialog>`; `.messages` (`KeepPromptMessages`) overrides its text.
 */

import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { hasKeepPrompt, type KeepAnswer, type KeepQuestion, setKeepPrompt } from '../keepConsent';
import './confirmDialog';
import { DEFAULT_KEEP_PROMPT_MESSAGES, type KeepPromptMessages } from './keepPromptMessages';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export { DEFAULT_KEEP_PROMPT_MESSAGES, type KeepPromptMessages } from './keepPromptMessages';

interface Asking {
  question: KeepQuestion;
  answer: (answer: KeepAnswer | undefined) => void;
}

/** The question's text: its heading, message and the two answers */
export function keepQuestionText(question: KeepQuestion, m: KeepPromptMessages) {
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

  @state() _asking?: Asking;
  _queue: Asking[] = [];
  _stop?: () => void;

  get _m(): KeepPromptMessages {
    return { ...DEFAULT_KEEP_PROMPT_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = setKeepPrompt((question) => this.ask(question));
  }

  override disconnectedCallback(): void {
    this._stop?.();
    this._stop = undefined;
    for (const asking of [this._asking, ...this._queue.splice(0)]) asking?.answer(undefined);
    this._asking = undefined;
    super.disconnectedCallback();
  }

  /** Asks `question`, after those asked before; resolves to the user's answer */
  ask(question: KeepQuestion): Promise<KeepAnswer | undefined> {
    return new Promise((answer) => {
      this._queue.push({ question, answer });
      if (!this._asking) this._next();
    });
  }

  _next(): void {
    this._asking = this._queue.shift();
  }

  _answer(answer: KeepAnswer | undefined): void {
    this._asking?.answer(answer);
    this._next();
  }

  override render() {
    const asking = this._asking;
    if (!asking) return nothing;
    const text = keepQuestionText(asking.question, this._m);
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

/** Adds a `<str-keep-prompt>` to the page when no prompt is registered (and there is a page) */
export function ensureKeepPrompt(): void {
  if (hasKeepPrompt() || typeof document === 'undefined' || !document.body) return;
  document.body.append(document.createElement('str-keep-prompt'));
}

declare global {
  interface HTMLElementTagNameMap {
    'str-keep-prompt': StrKeepPrompt;
  }
}
