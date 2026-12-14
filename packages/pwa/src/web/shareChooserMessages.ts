/** User-facing text of `<str-share-chooser>`, with English defaults apps can override */

export interface ShareChooserMessages {
  heading: string;
  hint: string;
}

export const DEFAULT_SHARE_CHOOSER_MESSAGES: ShareChooserMessages = {
  heading: 'Share to…',
  hint: 'Choose where to use what you shared.',
};
