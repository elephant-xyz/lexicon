export { cn } from 'cn';

/** Route of a data group's page. Labels can carry stray spaces ("HOA "). */
export const groupPath = (label: string) => `/group/${encodeURIComponent(label.trim())}`;

/** Underlined text link: the one form for "go somewhere". */
export const linkClass =
  'rounded-sm underline decoration-border underline-offset-4 hover:decoration-foreground';

/** The detail pane's title: an entry's name, or the statement of an empty or missing page. */
export const titleClass = 'text-[clamp(24px,2.2vw,31px)] leading-[1.08] font-bold';
