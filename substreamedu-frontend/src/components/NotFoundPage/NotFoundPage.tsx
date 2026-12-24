import React from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { Compass, Film, BookOpen } from 'lucide-react';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { Button, EmptyState } from '../ui';
import styles from './NotFoundPage.module.css';

const NotFoundPage: React.FC = () => {
  const intl = useIntl();
  usePixzenTheme();

  return (
    <main className={styles.page}>
      <div className={styles.frame}>
        <EmptyState
          icon={<Compass size={24} />}
          eyebrow={intl.formatMessage({ id: 'notFound.eyebrow', defaultMessage: 'ERROR 404' })}
          title={intl.formatMessage({ id: 'notFound.title', defaultMessage: 'Page Not Found' })}
          description={intl.formatMessage({ id: 'notFound.description', defaultMessage: 'This scene is missing from the reel. Jump back to your workspace or open a film or graded book.' })}
          action={
            <Button asChild variant="primary">
              <Link to="/">{intl.formatMessage({ id: 'notFound.home', defaultMessage: 'Return to homepage' })}</Link>
            </Button>
          }
          secondaryAction={
            <div className={styles.quickLinks}>
              <Button asChild variant="secondary" size="sm">
                <Link to="/videos">
                  <Film size={14} />
                  <span>{intl.formatMessage({ id: 'notFound.videos', defaultMessage: 'Videos' })}</span>
                </Link>
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link to="/books">
                  <BookOpen size={14} />
                  <span>{intl.formatMessage({ id: 'notFound.books', defaultMessage: 'Books' })}</span>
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
