export function exampleHeader(
  header: HTMLElement,
  options: {
    folder?: string;
    all?: string;
    ui: { followColorScheme: (scheme: 'system' | 'light' | 'dark') => () => void };
  }
): void;
