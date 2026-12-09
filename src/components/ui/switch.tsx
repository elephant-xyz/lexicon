import * as React from 'react';
import { cn } from 'cn';
import { Switch as SwitchPrimitive } from 'radix-ui';

/**
 * A pill track with a round thumb, in the ink of whatever ground it sits on. The state is the
 * thumb's position (and its icon, passed as children), not a colour. `after:` widens the hit area.
 */
function Switch({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full bg-foreground/25 transition-colors after:absolute after:-inset-2.5 hover:bg-foreground/40 disabled:pointer-events-none disabled:opacity-50',
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none flex size-5 translate-x-0.5 items-center justify-center rounded-full bg-foreground text-background transition-transform duration-200 ease-out data-[state=checked]:translate-x-[22px] motion-reduce:transition-none [&_svg]:size-3"
      >
        {children}
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  );
}

export { Switch };
