/**
 * `console.warn`, which every JavaScript runtime has. Declared here so the package needs no DOM
 * or Node types: its code stays framework-free.
 */
declare const console: { warn: (...data: unknown[]) => void };
