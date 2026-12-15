/** Ignite UI's elements behind the tabs wrapper; loaded on demand (`load.ts`) */

import {
  defineComponents,
  IgcTabComponent,
  IgcTabsComponent,
  IgcThemeProviderComponent,
} from 'igniteui-webcomponents';

defineComponents(IgcTabComponent, IgcTabsComponent, IgcThemeProviderComponent);

export { setLibraryLocale } from './libraryLocale';
export { igniteStyles } from './styles';
