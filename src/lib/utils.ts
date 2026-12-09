export { cn } from 'cn';

/** Route of a data group's page. Labels can carry stray spaces ("HOA "). */
export const groupPath = (label: string) => `/group/${encodeURIComponent(label.trim())}`;
