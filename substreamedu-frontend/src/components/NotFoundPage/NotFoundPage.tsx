import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Film, BookOpen } from 'lucide-react';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { Button, EmptyState } from '../ui';
import styles from './NotFoundPage.module.css';

const NotFoundPage: React.FC = () => {
  usePixzenTheme();

  return (
    <main className={styles.page}>
      <div className={styles.frame}>
        <EmptyState
          icon={<Compass size={24} />}
          eyebrow="ERROR 404"
          title="Page Not Found"
          description="This scene is missing from the reel. Jump back to your workspace or open a film or graded book."
          action={
            <Button asChild variant="primary">
              <Link to="/">Return to homepage</Link>
            </Button>
          }
          secondaryAction={
            <div className={styles.quickLinks}>
              <Button asChild variant="secondary" size="sm">
                <Link to="/videos">
                  <Film size={14} />
                  <span>Videos</span>
                </Link>
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link to="/books">
                  <BookOpen size={14} />
                  <span>Books</span>
                </Link>
              </Button>
            </div>
          }
        />
      </div>
    </main>
  );
};

export default NotFoundPage;
