import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRightIcon, MoonIcon, SunIcon } from 'lucide-react';
import { Switch } from '@/components/ui/switch';

interface SiteHeaderProps {
  /** The search field, when the page has one. */
  children?: React.ReactNode;
}

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
const shownDark = () =>
  (document.documentElement.dataset.theme ?? (systemDark() ? 'dark' : 'light')) === 'dark';

/**
 * Light or dark, by hand. The page follows the system until the switch says otherwise; the choice
 * is `data-theme` on <html> (which `index.css` reads) and is kept in localStorage, which
 * `index.html` applies before first paint.
 */
const ThemeSwitch: React.FC = () => {
  const [dark, setDark] = useState(shownDark);

  // With no choice made, the page follows the system, so the switch must too
  useEffect(() => {
    const system = window.matchMedia?.('(prefers-color-scheme: dark)');
    const sync = () => setDark(shownDark());
    system?.addEventListener('change', sync);
    return () => system?.removeEventListener('change', sync);
  }, []);

  const choose = (next: boolean) => {
    const root = document.documentElement;
    try {
      // Choosing what the system already shows drops the choice: the page follows the system again
      if (next === systemDark()) {
        delete root.dataset.theme;
        localStorage.removeItem('theme');
      } else {
        root.dataset.theme = next ? 'dark' : 'light';
        localStorage.setItem('theme', root.dataset.theme);
      }
    } catch {
      // Storage is blocked: the choice still holds for this visit
    }
    setDark(next);
  };

  return (
    <Switch checked={dark} onCheckedChange={choose} aria-label="Dark mode" title="Dark mode">
      {dark ? <MoonIcon aria-hidden="true" /> : <SunIcon aria-hidden="true" />}
    </Switch>
  );
};

/**
 * The one espresso bar, pinned to the top of every page: the product name (the page's h1),
 * the search, the way out to elephant.xyz, and the light/dark switch.
 */
const SiteHeader: React.FC<SiteHeaderProps> = ({ children }) => {
  const { search } = useLocation();

  return (
    <header className="band-espresso sticky top-0 z-20 flex h-16 items-center gap-4 px-4 sm:px-6">
      <h1 className="shrink-0 text-lg font-bold whitespace-nowrap lg:w-64">
        <Link to={{ pathname: '/', search }} className="flex items-center gap-3 rounded-sm">
          <img src="/logoElephant-white.svg" alt="" className="size-8" />
          <span className="max-sm:sr-only">Elephant Lexicon</span>
        </Link>
      </h1>
      <div className="min-w-0 flex-1">{children}</div>
      <a
        href="https://elephant.xyz"
        target="_blank"
        rel="noopener noreferrer"
        className="flex shrink-0 items-center gap-1 rounded-sm text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground max-md:hidden"
      >
        elephant.xyz
        <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
      </a>
      <ThemeSwitch />
    </header>
  );
};

export default SiteHeader;
