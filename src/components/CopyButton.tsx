import React from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface CopyButtonProps extends Omit<React.ComponentProps<'button'>, 'value' | 'onCopy'> {
  /** The text put on the clipboard. */
  value: string;
  /** The value copied most recently (from `useCopyToClipboard`); the chip turns green while it matches. */
  copiedValue: string | null;
  onCopy: (value: string) => void;
  /** Visible label. Defaults to the value itself. */
  children?: React.ReactNode;
  /** Show the copy icon. Off for long runs of values (enums), where the chip shape says enough. */
  icon?: boolean;
  /** Literal code (a regex, a CID): set it in the monospace face. */
  mono?: boolean;
}

/**
 * "Copy a value": the one form for enum values, patterns, formats, CIDs and examples.
 * The label stays put on copy (no layout shift): the chip fills green for a moment and the
 * shared live region announces it (see `useCopyToClipboard`).
 */
const CopyButton: React.FC<CopyButtonProps> = ({
  value,
  copiedValue,
  onCopy,
  children = value,
  icon = true,
  mono = false,
  className,
  ...rest
}) => {
  const copied = copiedValue === value;
  const Icon = copied ? CheckIcon : CopyIcon;
  return (
    <Button
      type="button"
      variant="chip"
      size="chip"
      title="Copy to clipboard"
      data-copied={copied || undefined}
      className={cn(
        'h-auto text-left break-all whitespace-normal data-copied:bg-primary data-copied:text-primary-foreground data-copied:hover:bg-primary data-copied:hover:text-primary-foreground',
        mono && 'font-mono',
        className
      )}
      onClick={() => onCopy(value)}
      {...rest}
    >
      <span>{children}</span>
      {icon && <Icon className="opacity-60" aria-hidden="true" />}
    </Button>
  );
};

export default CopyButton;
