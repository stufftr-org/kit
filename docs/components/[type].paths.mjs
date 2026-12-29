import { componentTypes, loadSchema } from '../.vitepress/componentData.mjs';
import { componentPage } from '../.vitepress/componentPage.mjs';

// A page per component of the manifest schema (#666). No `watch`: a glob outside docs/ makes
// VitePress scan the whole repository; restart `docs:dev` after the schema changed
export default {
  paths() {
    const schema = loadSchema();
    return componentTypes(schema).map((type) => componentPage(schema, type));
  },
};
