import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-body text-xs font-medium leading-4 whitespace-nowrap select-none',
  {
    variants: {
      variant: {
        default: 'bg-surface-soft border-hairline text-body',
        solid: 'bg-primary border-primary text-on-primary',
        outline: 'bg-transparent border-hairline-strong text-body',
        accent: 'bg-accent-soft border-hairline text-accent',
        success: 'bg-surface-soft border-hairline text-body',
        danger: 'bg-surface-soft border-hairline text-body',
        warning: 'bg-surface-soft border-hairline text-body',
        cefr: 'bg-surface-soft border-hairline font-mono tabular-nums text-ink',
        'srs-new': 'bg-surface-soft border-hairline text-body',
        'srs-learning': 'bg-surface-soft border-hairline text-body',
        'srs-mastered': 'bg-surface-soft border-hairline text-body',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

const STATUS_DOT_CLASS: Partial<Record<NonNullable<VariantProps<typeof badgeVariants>['variant']>, string>> = {
  success: 'bg-success',
  danger: 'bg-danger',
  warning: 'bg-warning',
  'srs-new': 'bg-mute',
  'srs-learning': 'bg-accent',
  'srs-mastered': 'bg-success',
};

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, children, ...props }, ref) => {
    const dotClass = variant ? STATUS_DOT_CLASS[variant] : undefined;
    return (
      <span
        ref={ref}
        className={cn(badgeVariants({ variant, className }))}
        {...props}
      >
        {dotClass && (
          <span
            aria-hidden="true"
            className={cn('inline-block h-1.5 w-1.5 shrink-0 rounded-full', dotClass)}
          />
        )}
        {children}
      </span>
    );
  }
);
Badge.displayName = 'Badge';

export { Badge, badgeVariants };
