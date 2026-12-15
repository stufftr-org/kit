/** Ignite UI's elements behind the combo wrapper; loaded on demand (`load.ts`) */

import {
  defineComponents,
  IgcComboComponent,
  IgcThemeProviderComponent,
} from 'igniteui-webcomponents';

defineComponents(IgcComboComponent, IgcThemeProviderComponent);

export { setLibraryLocale } from './libraryLocale';
export { igniteStyles } from './styles';
