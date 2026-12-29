/**
 * Loads `kit.ts`, on the client only, once. One import instead of one per package: Next's bundler
 * (Turbopack, 16.4 and 16.5) may start a module before a file it needs has arrived when imports
 * sharing files load at the same time ("module factory is not available"), and then the editor
 * and the preview never show (#732). What loads parts of its own is drawn after this
 */
let kit: Promise<unknown> | undefined;

export const loadKit = (): Promise<unknown> => (kit ??= import('./kit'));
