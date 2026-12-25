/**
 * Sets the language of Ignite UI's own texts and date formats. Each piece exports it and `load.ts`
 * calls it, so the pieces know nothing of the app: they can be files of their own (the CDN's).
 */

import { setCurrentI18n } from 'igniteui-webcomponents';

export const setLibraryLocale = (locale: string): void => {
  setCurrentI18n(locale);
};
