import * as React from 'react';
import { cn } from 'cn';
import { ChevronDownIcon } from 'lucide-react';

function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <div className={cn('relative w-fit', className)} data-slot="native-select-wrapper">
      <select
        data-slot="native-select"
        className="h-11 w-full min-w-0 cursor-pointer appearance-none rounded-full border border-input bg-card pr-11 pl-5 text-base font-semibold text-foreground transition-colors hover:border-foreground disabled:pointer-events-none disabled:opacity-50"
        {...props}
      />
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-foreground"
        aria-hidden="true"
      />
    </div>
  );
}

function NativeSelectOption(props: React.ComponentProps<'option'>) {
  return <option data-slot="native-select-option" {...props} />;
}

export { NativeSelect, NativeSelectOption };
