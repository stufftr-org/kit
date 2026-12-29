import { packageGroups } from '../.vitepress/packages.mjs';

// No `watch`: a glob over packages/ hangs the build; the list is read again on each build
export default {
  load: () => packageGroups(),
};
