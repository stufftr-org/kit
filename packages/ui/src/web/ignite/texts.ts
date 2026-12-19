/**
 * A wrapper's messages as the library's own texts. Only what the app set is passed on: the rest
 * stays the library's, in the app's locale where the library has it.
 */
export const libraryTexts = <T extends object>(
  keys: Readonly<Record<keyof T, string>>,
  messages: Partial<T> | undefined
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(messages ?? {}).flatMap(([name, text]) =>
      typeof text === 'string' && name in keys ? [[keys[name as keyof T], text]] : []
    )
  );
