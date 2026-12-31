import type { ChatForm } from '../chatForm';
import type { SecurityLevel } from '../types';

/** `<str-chat>`'s attributes as one object (`config`), e.g. from a manifest or a CMS */
export interface ChatConfig {
  transport?: string;
  target?: string;
  /** A community's id or invite link, and one channel of it */
  community?: string;
  channel?: string;
  members?: string | readonly string[];
  relays?: string | readonly string[];
  plugins?: string | readonly string[];
  /** The input's form: JSON, a manifest's `30078:` address, or the object */
  input?: string | ChatForm;
  /** The app's own form in the input's place: a manifest's `30078:` address */
  form?: string;
  viewPlugins?: string | readonly string[];
  mode?: 'read' | 'write' | 'read-write';
  minSecurity?: SecurityLevel;
  allowDowngrade?: boolean;
  heading?: string;
  theme?: string;
}

const text = (value: string | readonly string[]): string =>
  typeof value === 'string' ? value : value.join(',');

/** The element's properties a config sets; lists may be arrays in it */
export const configProperties = (config: ChatConfig): Record<string, unknown> => {
  const { members, relays, plugins, viewPlugins, ...rest } = config;
  return {
    ...rest,
    ...(members ? { members: text(members) } : {}),
    ...(relays ? { relays: text(relays) } : {}),
    ...(plugins ? { plugins: text(plugins) } : {}),
    ...(viewPlugins ? { viewPlugins: text(viewPlugins) } : {}),
  };
};
