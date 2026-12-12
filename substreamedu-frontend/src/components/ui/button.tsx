import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-body text-sm font-medium leading-tight no-underline transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 active:scale-[0.98] select-none cursor-pointer max-sm:min-h-[44px]',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-on-primary border border-primary hover:bg-primary-hover hover:border-primary-hover',
        primary:
          'bg-primary text-on-primary border border-primary hover:bg-primary-hover hover:border-primary-hover',
        accent:
          'bg-accent text-on-accent border border-accent hover:bg-accent-light hover:border-accent-light',
        secondary:
          'bg-transparent text-ink border border-hairline-strong hover:bg-surface-hover',
        outline:
          'bg-transparent text-ink border border-hairline-strong hover:bg-surface-hover',
        destructive:
          'bg-danger text-on-accent border border-danger hover:opacity-90 active:opacity-85',
        ghost:
          'bg-transparent text-body border border-transparent hover:bg-surface-hover hover:text-ink',
        link: 'bg-transparent text-ink border-none underline-offset-4 hover:underline active:scale-100 px-0',
      },
      size: {
        default: 'h-9 px-4 py-2 rounded-md',
        sm: 'h-8 px-3 text-xs rounded-md',
        lg: 'h-11 px-5 text-sm rounded-md',
        square: 'h-9 px-4 py-2 rounded-md',
        icon: 'h-9 w-9 rounded-md p-0 max-sm:h-11 max-sm:w-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
