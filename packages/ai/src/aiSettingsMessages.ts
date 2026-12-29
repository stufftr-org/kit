/** <str-ai-settings>'s text besides the dialog's (`AiFillMessages`), English defaults */
export interface AiSettingsMessages {
  settingsHint: string;
  save: string;
  saved: string;
}

export const DEFAULT_AI_SETTINGS_MESSAGES: AiSettingsMessages = {
  settingsHint:
    'Used for “Fill with AI” in every form of this app. Pages can’t read your key. Empty the field to forget it.',
  save: 'Save',
  saved: 'Saved',
};
