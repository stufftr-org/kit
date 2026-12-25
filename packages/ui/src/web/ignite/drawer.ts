/** Ignite UI's elements behind the drawer wrapper; loaded on demand (`load.ts`) */

import {
  defineComponents,
  IgcNavDrawerComponent,
  IgcNavDrawerItemComponent,
  IgcThemeProviderComponent,
} from 'igniteui-webcomponents';

defineComponents(IgcNavDrawerComponent, IgcNavDrawerItemComponent, IgcThemeProviderComponent);

export { setLibraryLocale } from './libraryLocale';
export { igniteStyles } from './styles';
