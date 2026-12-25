import { NP_ICON_VIEW_BOX, type StrIconName, strIcons } from '@stufftr/ui';

/** An icon of `@stufftr/ui`, as its Lit `icon()` draws it */
export const Icon = ({ name }: { name: StrIconName }) => (
  <svg className="str-icon" viewBox={NP_ICON_VIEW_BOX} aria-hidden="true">
    <path d={strIcons[name]} />
  </svg>
);
