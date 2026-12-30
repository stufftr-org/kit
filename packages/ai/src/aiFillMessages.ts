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
  /** Sends the picture that is in the form */
  formImage: string;
  formImageUnread: string;
  /** Puts the chosen image in the form too */
  keepImage: string;
  /** Asks for better versions of the short texts too */
  improve: (labels: readonly string[]) => string;
  /** Other people's versions of the page, before an AI is asked */
  versionsHeading: string;
  versionsHint: string;
  /** Better texts to compare with the form's */
  suggestionsHeading: string;
  suggestionsHint: string;
  now: string;
  suggested: string;
  suggestedBy: (author: string) => string;
  useTicked: string;
  /** Without a key: the prompt for another AI, and its answer */
  anyAi: string;
  anyAiHint: string;
  copyPrompt: string;
  pastedAnswer: string;
  useAnswer: string;
  /** The fields the user filled in, which are sent and stay */
  given: (labels: readonly string[]) => string;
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
  /** Nothing typed, no text, no image */
  nothingToRead: string;
  /** Every field it may fill has a value */
  nothingToFill: string;
  /** Said after: the fields the AI filled */
  filled: string;
  filledHint: string;
  filledNone: string;
  /** What the AI gave that isn't in the form, e.g. a place that wasn't found */
  unused: (answers: readonly string[]) => string;
  /** What a field can't hold, each with why */
  refused: (answers: readonly string[]) => string;
  /** What the form has no field for */
  unknown: (answers: readonly string[]) => string;
  done: string;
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
  textHint:
    'A post, an announcement, notes: the AI fills in what it says, for you to check. Without a text or an image it uses what it knows about what you filled in, and may be wrong.',
  image: 'Image (optional)',
  formImage: 'Send the picture in the form',
  formImageUnread:
    "The picture in the form couldn't be read. Choose it below, or untick “Send the picture in the form”.",
  keepImage: 'Use it as the picture in the form too',
  improve: (labels) => `Also suggest a better text for: ${labels.join(', ')}`,
  versionsHeading: 'Others have this already',
  versionsHint: "From other people's versions of this page. Tick what you want to take.",
  suggestionsHeading: 'Better texts',
  suggestionsHint: 'Tick what you want to use. What you leave out stays as it is.',
  now: 'Now',
  suggested: 'Suggested',
  suggestedBy: (author) => `From ${author}`,
  useTicked: 'Use the ticked ones',
  anyAi: 'No key? Use any AI',
  anyAiHint:
    'Copy the prompt into any AI, with the image if you have one, then paste its answer here. It is checked the same way.',
  copyPrompt: 'Copy the prompt',
  pastedAnswer: "The AI's answer",
  useAnswer: 'Use this answer',
  given: (labels) => `Sent as facts, and kept as you wrote them: ${labels.join(', ')}`,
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
  nothingToRead: 'Fill in a field of the form first, or add a text or an image',
  nothingToFill: 'Every field the AI may fill has a value. Empty one to have it filled',
  filled: 'Filled by the AI',
  filledHint: 'Check these before you publish: an AI makes mistakes.',
  filledNone: 'The AI found nothing for the empty fields',
  unused: (answers) => `Not found, add it yourself: ${answers.join('; ')}`,
  refused: (answers) => `Doesn't fit its field, add it yourself: ${answers.join('; ')}`,
  unknown: (answers) => `The form has no field for: ${answers.join('; ')}`,
  done: 'Done',
  privacy: (provider) =>
    `What you filled in, the text, the image and your key go to ${provider} from this browser. Nothing is published: you check the form first.`,
};
