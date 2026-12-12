import * as React from 'react';

import { cn } from '../../lib/utils';

export interface InputProps extends React.ComponentProps<'input'> {
  invalid?: boolean;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, invalid, 'aria-invalid': ariaInvalid, ...props }, ref) => {
    const isInvalid = Boolean(invalid || ariaInvalid === true || ariaInvalid === 'true');
    return (
      <input
        type={type}
        aria-invalid={isInvalid ? true : ariaInvalid}
        className={cn(
          'flex h-10 md:h-9 w-full rounded-md border bg-surface px-3 py-2 text-base md:text-sm font-body text-ink placeholder:text-mute transition-colors duration-fast focus-visible:outline-none focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-40',
          isInvalid ? 'border-danger focus-visible:border-danger' : 'border-hairline',
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export interface TextareaProps extends React.ComponentProps<'textarea'> {
  invalid?: boolean;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid, 'aria-invalid': ariaInvalid, ...props }, ref) => {
    const isInvalid = Boolean(invalid || ariaInvalid === true || ariaInvalid === 'true');
    return (
      <textarea
        aria-invalid={isInvalid ? true : ariaInvalid}
        className={cn(
          'flex min-h-[84px] w-full rounded-md border bg-surface px-3 py-2 text-base md:text-sm font-body text-ink placeholder:text-mute transition-colors duration-fast focus-visible:outline-none focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-40 resize-y',
          isInvalid ? 'border-danger focus-visible:border-danger' : 'border-hairline',
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Textarea.displayName = 'Textarea';

export { Input, Textarea };
