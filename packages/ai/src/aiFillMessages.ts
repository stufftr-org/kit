/** <str-ai-fill>'s text, English defaults; apps override any of it (`messages`) */
export interface AiFillMessages {
  /** The action's name in the composer's menu */
  label: string;
  provider: string;
  remember: string;
  /** The folded help under the key */
  keyHelp: string;
  /** In the help, after the provider's steps: what the key is and how to stay safe */
  keyHelpSafety: (provider: string) => string;
  text: string;
  textHint: string;
  image: string;
  fill: string;
  asking: (provider: string) => string;
  checkingLinks: string;
  /** The links the AI gave that the text doesn't have */
  linksHeading: string;
  linksHint: string;
  /** What a link's site calls it: by the name asked (`checked`), another, or none could be asked */
  linkNote: (names: readonly string[], checked: boolean) => string;
  back: string;
  noProvider: string;
  noKey: string;
  /** Said before sending: what leaves the device */
  privacy: (provider: string) => string;
}

export const DEFAULT_AI_FILL_MESSAGES: AiFillMessages = {
  label: 'Fill with AI',
  provider: 'AI',
  remember: 'Remember the key on this device',
  keyHelp: 'How do I get a key?',
  keyHelpSafety: (provider) =>
    `The key is like a password to your ${provider} account: it is sent only to ${provider}, from this browser. Use it only in apps you trust, set a spending limit there, and delete the key there when you stop using it.`,
  text: 'Text to fill the form from',
  textHint: 'A post, an announcement, notes: the AI fills in what it says, for you to check',
  image: 'Image (optional)',
  fill: 'Fill the form',
  asking: (provider) => `Asking ${provider}…`,
  checkingLinks: 'Checking the links…',
  linksHeading: 'Links to confirm',
  linksHint:
    'The AI gave these, your text does not have them. Open each one and tick only the right ones; the others are left out.',
  linkNote: (names, checked) => {
    if (checked) return `checked: ${names.join(' · ')}`;
    return names.length ? `its site calls it: ${names.join(' · ')}` : "couldn't be checked";
  },
  back: 'Back',
  noProvider: 'No AI is set up in this app',
  noKey: 'Enter your API key first',
  privacy: (provider) =>
    `The text, the image and your key go to ${provider} from this browser. Nothing is published: you check the form first.`,
};
