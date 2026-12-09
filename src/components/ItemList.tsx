import React from 'react';
import { cn } from '@/lib/utils';

/** A list of entries, one ruled row each. */
export const ItemList = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div data-slot="item-list" className={className} {...props} />
);

/** One entry: a CardHeader and, when expanded, an ItemBody. */
export const Item = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div
    data-slot="item"
    className={cn('border-b border-divider last:border-b-0', className)}
    {...props}
  />
);

/** The expanded content of an Item. Pass the id the header's toggle controls. */
export const ItemBody = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div data-slot="item-body" className={cn('pt-1 pb-8', className)} {...props} />
);
