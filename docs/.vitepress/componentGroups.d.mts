// Types of componentGroups.mjs, for TypeScript code that reads it (the docs' browser test)

/** The groups of the overview and the sidebar: [name, component types] */
export declare const GROUPS: [string, string[]][];
/** Components whose example reads the docs' sample events */
export declare const READS_SAMPLES: Set<string>;
/** Components whose example is code only, with the reason shown on their page */
export declare const CODE_ONLY: Map<string, string>;
/** The group of a component */
export declare const groupOf: (type: string) => string;
