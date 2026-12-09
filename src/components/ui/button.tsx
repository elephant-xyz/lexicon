import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { Slot } from 'radix-ui';

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center border border-transparent whitespace-nowrap transition-colors select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // The one primary action in a view: green pill, espresso label
        default: 'rounded-full bg-primary font-bold tracking-[0.01em] text-primary-foreground',
        outline:
          'rounded-full border-border bg-card font-semibold text-foreground hover:bg-secondary aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-card',
        ghost: 'rounded-full font-semibold text-foreground hover:bg-secondary',
        link: 'rounded-sm font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground',
        // A value that copies on click: tag corners; inks over on hover
        chip: 'max-w-full cursor-copy justify-start rounded-sm bg-secondary font-normal text-foreground hover:bg-foreground hover:text-card',
      },
      size: {
        default: 'h-11 gap-2 px-5 text-[15px]',
        sm: 'h-9 gap-1.5 px-3.5 text-sm',
        chip: 'min-h-7 gap-1.5 px-2 py-1 text-[13px] [&_svg:not([class*=size-])]:size-3.5',
        icon: 'size-11',
        'icon-sm': 'size-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
