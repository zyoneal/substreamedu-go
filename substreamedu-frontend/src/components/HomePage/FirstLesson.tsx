import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight, Bookmark, Check } from 'lucide-react';
import { translateKnown } from '../../locales/knownMessages';
import { GUEST_LIMIT } from '../shared/translationPopover.logic';
import { Button, Card } from '../ui';
import { scene, useLessonSelection } from './useLessonSelection';
import { GuestLimitService } from '../../services/GuestLimitService';
import { AnalyticsService } from '../../services/AnalyticsService';
import styles from './FirstLesson.module.css';

export function FirstLesson({ embedded = false }: { embedded?: boolean }) {
  const intl = useIntl();
  const navigate = useNavigate();
  const [blocked, setBlocked] = useState(false);
  const meaning = intl.formatMessage({ id: 'homePage.intro.meaning', defaultMessage: scene.definition });

  const { line, result, pending, failure, showExample } = useLessonSelection(intl.locale, meaning);

  useEffect(() => {
    setBlocked(false);
    // The pilot counts phrases people select themselves.
    if (result && !result.example) AnalyticsService.trackFirstLesson('translation');
  }, [result]);

  function save() {
    if (!result) return;
    if (GuestLimitService.getPendingSaveWord()) {
      setBlocked(true);
      return;
    }
    GuestLimitService.setPendingSaveWord({
      resourceName: scene.sourceLabel, highlightedText: result.text, context: scene.context,
      definition: result.definition, translation: result.translation, returnUrl: '/learning',
    });
    if (GuestLimitService.getPendingSaveWord()?.highlightedText !== result.text) {
      setBlocked(true);
      return;
    }
    AnalyticsService.trackSaveWord({ status: 'guest_blocked', source: 'demo' });
    navigate('/login', { state: { from: '/learning' } });
  }

  return (
    <section id="try-phrase" className={styles.section} aria-labelledby="intro-heading">
      <div className={styles.container}>
        <div className={styles.layout}>
          <div className={styles.editorialCol}>
            {embedded ? (
              <h2 id="intro-heading" className={styles.title}>
                <FormattedMessage id="homePage.intro.title" defaultMessage="Try translating a phrase" />
              </h2>
            ) : (
              <h1 id="intro-heading" className={styles.heading}>
                <FormattedMessage id="homePage.hero.title" defaultMessage="Learn English from content you love." />
              </h1>
            )}
            <p id="intro-hint" className={styles.sub}>
              <FormattedMessage id="homePage.intro.hint" defaultMessage="Select “call it a day” or any other phrase as if you were copying it. On mobile, press and hold, then drag the handles." />
            </p>
          </div>
          <Card data-surface="espresso" className={styles.scene}>
            <p className={styles.caption}>
              <FormattedMessage id="homePage.intro.scene" defaultMessage="After rehearsal" />
            </p>
            <p ref={line} tabIndex={0} className={styles.line} lang="en" aria-describedby="intro-hint">{scene.context}</p>
            <div aria-busy={pending}>
              {pending && <span role="status"><FormattedMessage id="common.loading" defaultMessage="Loading…" /></span>}
              {failure && <p role="alert">{failure === GUEST_LIMIT ? translateKnown(intl, failure) : <FormattedMessage id="homePage.intro.failed"
                defaultMessage="Translation unavailable. Try selecting “call it a day”." />}</p>}
              {!result && !pending && (
                <div className={styles.actions}>
                  {failure === GUEST_LIMIT && (
                    <Button asChild size="lg"><Link to="/login"><FormattedMessage id="popup.signIn" defaultMessage="Sign in" /></Link></Button>
                  )}
                  <Button type="button" variant="secondary" size="lg" onClick={showExample}>
                    <FormattedMessage id="homePage.intro.example" defaultMessage="Show an example" />
                  </Button>
                </div>
              )}
              {result && <>
                <p className={styles.selected} lang="en">{result.text}</p>
                <p className={styles.meaning} role="status"><Check aria-hidden="true" size={18} />{result.translation}</p>
                <div className={styles.actions}>
                  <Button asChild size="lg"><Link to="/review-demo">
                    <FormattedMessage id="homePage.intro.practice" defaultMessage="Practice three phrases" />
                    <ArrowRight aria-hidden="true" />
                  </Link></Button>
                  <Button type="button" size="lg" variant="secondary" onClick={save}>
                    <Bookmark aria-hidden="true" />
                    <FormattedMessage id="homePage.intro.save" defaultMessage="Sign in to save" />
                  </Button>
                </div>
                {blocked && <p role="alert">
                  <FormattedMessage id="homePage.intro.blocked" defaultMessage="Could not create a draft. Check your pending phrase or browser storage." />
                </p>}
              </>}
            </div>
          </Card>
          {!embedded && <Link to="/youtube-demo?onboarding=true" className={styles.video}>
            <FormattedMessage id="homePage.hero.ctaPrimary" defaultMessage="Try for free" />
            <ArrowRight size={16} aria-hidden="true" />
          </Link>}
        </div>
      </div>
    </section>
  );
}
