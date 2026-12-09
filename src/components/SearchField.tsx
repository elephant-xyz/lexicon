import React, { useEffect, useRef } from 'react';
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

/**
 * A search input with its icon and a clear button; Escape clears too.
 * `/` (when not typing in a field) and Cmd/Ctrl+K (anywhere) move focus to it.
 */
const SearchField: React.FC<SearchFieldProps> = ({
  id,
  value,
  onChange,
  placeholder,
  className,
}) => {
  const inputRef = useRef<React.ComponentRef<'input'>>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest?.(
        'input, textarea, select, [contenteditable]'
      );
      const commandK = event.key?.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey);
      const slash = event.key === '/' && !typing && !event.metaKey && !event.ctrlKey;
      if (!commandK && !slash) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className={cn('relative', className)}>
      <SearchIcon
        className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        ref={inputRef}
        id={id}
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => e.key === 'Escape' && onChange('')}
        aria-keyshortcuts="/ Meta+K Control+K"
        className="px-11"
      />
      {value ? (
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
      ) : (
        // The shortcut, shown where a keyboard is likely
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 rounded-sm border border-border px-1.5 font-sans text-xs text-muted-foreground max-md:hidden"
        >
          /
        </kbd>
      )}
    </div>
  );
};

export default SearchField;
