/** <str-ai-fill>'s text, English defaults; apps override any of it (`messages`) */
export interface AiFillMessages {
  /** The action's name in the composer's menu */
  label: string;
  provider: string;
  remember: string;
  text: string;
  textHint: string;
  image: string;
  fill: string;
  asking: (provider: string) => string;
  noProvider: string;
  noKey: string;
  /** Said before sending: what leaves the device */
  privacy: (provider: string) => string;
}

export const DEFAULT_AI_FILL_MESSAGES: AiFillMessages = {
  label: 'Fill with AI',
  provider: 'AI',
  remember: 'Remember the key on this device',
  text: 'Text to fill the form from',
  textHint: 'A post, an announcement, notes: the AI fills in what it says, for you to check',
  image: 'Image (optional)',
  fill: 'Fill the form',
  asking: (provider) => `Asking ${provider}…`,
  noProvider: 'No AI is set up in this app',
  noKey: 'Enter your API key first',
  privacy: (provider) =>
    `The text, the image and your key go to ${provider} from this browser. Nothing is published: you check the form first.`,
};
