import React from 'react';
import { SearchIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface SearchFieldProps {
  /** Matches the `htmlFor` of the caller's `<label>`. */
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}

/** A search input with its icon and a clear button; Escape clears too. */
const SearchField: React.FC<SearchFieldProps> = ({
  id,
  value,
  onChange,
  placeholder,
  className,
}) => (
  <div className={cn('relative', className)}>
    <SearchIcon
      className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
      aria-hidden="true"
    />
    <Input
      id={id}
      type="text"
      placeholder={placeholder}
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => e.key === 'Escape' && onChange('')}
      className="px-11"
    />
    {value && (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => onChange('')}
        className="absolute top-1/2 right-1 -translate-y-1/2"
        title="Clear search"
        aria-label="Clear search"
      >
        <XIcon aria-hidden="true" />
      </Button>
    )}
  </div>
);

export default SearchField;
