import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronDownIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface CardHeaderProps {
  /** Plain item name; used in the toggle's accessible name. */
  name: string;
  /** Rendered name (e.g. with search highlights). Defaults to `name`. */
  title?: React.ReactNode;
  /** When set, the name of a collapsible row links to this route. */
  to?: string;
  /** What the item holds, e.g. "19 properties, 2 relationships". Read by screen readers only. */
  meta: string;
  /** One-line summary, shown only while collapsed (the body shows it in full). */
  description?: string;
  isExpanded: boolean;
  /** Omit for an entry that is always open (the detail pane): no toggle, and the name is the pane's title. */
  onToggle?: () => void;
  /** id of the element the toggle shows and hides. */
  bodyId: string;
  /** Badges and match indicators. */
  children?: React.ReactNode;
}

/**
 * Header shared by class, data-group and common-pattern items.
 * In a list the toggle's ::after covers the whole row, so clicking anywhere toggles;
 * the name link is layered above it and still navigates.
 */
const CardHeader: React.FC<CardHeaderProps> = ({
  name,
  title = name,
  to,
  meta,
  description,
  isExpanded,
  onToggle,
  bodyId,
  children,
}) => {
  const inList = Boolean(onToggle);
  const Heading = inList ? 'h3' : 'h2';

  return (
    <div
      data-slot="item-header"
      className={cn(
        'relative flex items-center gap-3',
        inList ? '-mx-3 min-h-12 rounded-md px-3 py-2 hover:bg-secondary' : 'pb-4'
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
        <Heading
          className={cn(
            'font-bold break-words',
            inList ? 'text-[17px]' : 'text-[clamp(24px,2.2vw,31px)] leading-[1.08]'
          )}
        >
          {to && inList ? (
            <Link
              to={to}
              className="relative z-1 rounded-sm underline decoration-transparent underline-offset-4 transition-colors hover:decoration-foreground"
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </Heading>
        <span data-slot="item-meta" className="sr-only">
          {meta}
        </span>
        {children}
        {inList && !isExpanded && description && (
          <span
            data-slot="item-description"
            className="min-w-0 flex-1 truncate text-sm text-muted-foreground max-md:hidden"
          >
            {description}
          </span>
        )}
      </div>
      {onToggle && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          data-slot="item-toggle"
          className="after:absolute after:inset-0"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={bodyId}
          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${name}`}
        >
          <ChevronDownIcon className={cn('transition-transform', isExpanded && 'rotate-180')} />
        </Button>
      )}
    </div>
  );
};

export default CardHeader;
