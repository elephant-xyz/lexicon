export { cn } from 'cn';

/** Route of a data group's page. Labels can carry stray spaces ("HOA "). */
export const groupPath = (label: string) => `/group/${encodeURIComponent(label.trim())}`;

/** Underlined text link: the one form for "go somewhere". */
export const linkClass =
  'rounded-sm underline decoration-border underline-offset-4 hover:decoration-foreground';

/** The detail pane's title: an entry's name, or the statement of an empty or missing page. */
export const titleClass = 'text-[clamp(24px,2.2vw,31px)] leading-[1.08] font-bold';

/** A section heading inside an entry ("Properties:", "Outbound relationships"): above row size. */
export const sectionClass = 'text-lg font-bold';

/** Small muted prose (a property's or relationship's comment), about 80 characters a line. */
export const proseClass = 'max-w-[52ch] text-sm text-muted-foreground';
