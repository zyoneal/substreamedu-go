import React, { ReactNode } from 'react';
import base from '../../GroupsPage/GroupsPage.module.css';
import { Book } from './Book';
import styles from './LessonRoom.module.css';

interface Props {
  title: string;
  text?: string;
  alert?: boolean;
  loading?: boolean;
  children?: ReactNode;
}

/** The room before the lesson is here, or when it never comes: a pile without a single word on it. */
export function LessonNotice({ title, text, alert, loading, children }: Props) {
  return (
    <main className={`${base.page} ${styles.page}`} aria-busy={loading}>
      <div className={base.panel}>
        <div role={alert ? 'alert' : loading ? 'status' : undefined}>
          <h1 className={styles.smallTitle}>{title}</h1>
          {text && <p className={base.legend}>{text}</p>}
        </div>
        {children && <div className={base.actions}>{children}</div>}
      </div>
      <div className={`${styles.view} ${styles.lonely}`} aria-hidden="true">
        <div className={styles.pile} data-busy={loading}>
          {[70, 96, 58].map((thick, index) => <Book key={thick} index={index} title={loading ? ' ' : '?'} thick={thick} />)}
        </div>
      </div>
    </main>
  );
}
