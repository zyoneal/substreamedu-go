import * as React from 'react';
import { cn } from '../../lib/utils';
import styles from './Row.module.css';

export type RowListProps = React.HTMLAttributes<HTMLDivElement>;

export const RowList = React.forwardRef<HTMLDivElement, RowListProps>(
  ({ className, role = 'list', ...props }, ref) => (
    <div ref={ref} role={role} className={cn(styles.list, className)} {...props} />
  )
);
RowList.displayName = 'RowList';

export interface RowProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  leading?: React.ReactNode;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  interactive?: boolean;
}

export const Row = React.forwardRef<HTMLDivElement, RowProps>(
  (
    {
      title,
      subtitle,
      leading,
      meta,
      trailing,
      interactive,
      onClick,
      onKeyDown,
      className,
      role,
      tabIndex,
      ...props
    },
    ref
  ) => {
    const isInteractive = Boolean(interactive || onClick);

    const content = (
      <>
        <div className={styles.main}>
          {leading && <span className={styles.leading}>{leading}</span>}
          <div className={styles.copy}>
            <span className={styles.title}>{title}</span>
            {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
          </div>
        </div>
        {(meta || trailing) && (
          <div className={styles.end}>
            {meta && <span className={styles.meta}>{meta}</span>}
            {trailing && <span className={styles.trailing}>{trailing}</span>}
          </div>
        )}
      </>
    );

    if (isInteractive) {
      return (
        <button
          ref={ref as React.Ref<HTMLButtonElement>}
          type="button"
          role={role}
          tabIndex={tabIndex}
          onClick={onClick as unknown as React.MouseEventHandler<HTMLButtonElement>}
          onKeyDown={onKeyDown as unknown as React.KeyboardEventHandler<HTMLButtonElement>}
          className={cn(styles.row, styles.interactive, className)}
          {...(props as React.ButtonHTMLAttributes<HTMLButtonElement>)}
        >
          {content}
        </button>
      );
    }

    return (
      <div
        ref={ref}
        role={role ?? 'listitem'}
        tabIndex={tabIndex}
        onKeyDown={onKeyDown}
        className={cn(styles.row, className)}
        {...props}
      >
        {content}
      </div>
    );
  }
);
Row.displayName = 'Row';
