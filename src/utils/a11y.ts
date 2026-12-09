/** `behavior` for scrollTo / scrollIntoView: instant when the user asked for reduced motion. */
export const scrollBehavior = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

/** Sets the message of the shared polite live region rendered by App (no-op when it is absent). */
export const announce = (message: string): void => {
  const region = document.getElementById('live-region');
  if (region) region.textContent = message;
};

/** Announces a clipboard copy; `null` (the copied state timing out) clears the region. */
export const announceCopied = (value: string | null): void =>
  announce(value === null ? '' : value.length > 60 ? 'Copied to clipboard' : `Copied ${value}`);
