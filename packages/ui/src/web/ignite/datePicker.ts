/** Ignite UI's elements behind the datePicker wrapper; loaded on demand (`load.ts`) */

import {
  defineComponents,
  IgcDatePickerComponent,
  IgcThemeProviderComponent,
} from 'igniteui-webcomponents';

defineComponents(IgcDatePickerComponent, IgcThemeProviderComponent);

export { setLibraryLocale } from './libraryLocale';
export { igniteStyles } from './styles';
