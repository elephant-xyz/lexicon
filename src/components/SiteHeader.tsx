import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRightIcon } from 'lucide-react';

interface SiteHeaderProps {
  /** The search field, when the page has one. */
  children?: React.ReactNode;
}

/**
 * The one espresso bar, pinned to the top of every page: the product name (the page's h1),
 * the search, and the way out to elephant.xyz.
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
    </header>
  );
};

export default SiteHeader;
