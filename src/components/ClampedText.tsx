import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ClampedTextProps {
  className?: string;
  /** Start in full, with no way to collapse: the search matched somewhere in the text. */
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/** A paragraph cut to three lines, with "Show more" only when that hides something. */
const ClampedText: React.FC<ClampedTextProps> = ({ className, defaultOpen = false, children }) => {
  const ref = useRef<React.ComponentRef<'p'>>(null);
  const [open, setOpen] = useState(defaultOpen);
  const [overflows, setOverflows] = useState(false);

  // Measured while clamped; the answer is kept once open, so "Show less" stays
  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);

  return (
    <div>
      <p ref={ref} className={cn(className, !open && 'line-clamp-3')}>
        {children}
      </p>
      {overflows && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="px-0"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Show less' : 'Show more'}
        </Button>
      )}
    </div>
  );
};

export default ClampedText;
