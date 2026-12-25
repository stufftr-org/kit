/** Ignite UI's elements behind the tree wrapper; loaded on demand (`load.ts`) */

import {
  defineComponents,
  IgcThemeProviderComponent,
  IgcTreeComponent,
  IgcTreeItemComponent,
} from 'igniteui-webcomponents';

defineComponents(IgcTreeComponent, IgcTreeItemComponent, IgcThemeProviderComponent);

export { setLibraryLocale } from './libraryLocale';
export { igniteStyles } from './styles';
