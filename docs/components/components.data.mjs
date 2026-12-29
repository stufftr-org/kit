import { componentGroups, contractOf, loadSchema } from '../.vitepress/componentData.mjs';

// The overview's data: every component by group, with its description
export default {
  load() {
    const schema = loadSchema();
    return componentGroups(schema).map(([group, types]) => ({
      group,
      components: types.map((type) => ({
        type,
        description: contractOf(schema, type).description,
      })),
    }));
  },
};
