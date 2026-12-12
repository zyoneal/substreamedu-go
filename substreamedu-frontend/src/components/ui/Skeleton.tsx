import React from 'react';
import styles from './Skeleton.module.css';

export interface SkeletonProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'line' | 'card' | 'bento' | 'circle';
}

export const Skeleton: React.FC<SkeletonProps> = ({
  variant = 'line',
  className = '',
  ...props
}) => {
  return (
    <span
      aria-hidden="true"
      className={`${styles.skeleton} ${styles[variant]} ${className}`.trim()}
      {...props}
    />
  );
};
