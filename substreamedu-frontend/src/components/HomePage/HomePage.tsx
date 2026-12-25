import React, { useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useIntl } from 'react-intl';
import {
  motion,
  AnimatePresence,
  useScroll,
  useSpring,
} from 'framer-motion';
import { DemoLink } from './DemoLink';
import { HomeExplore, HomeFooter } from './HomeExplore';
import { SEO } from '../SEO/SEO';
import {
  ORGANIZATION_JSON_LD,
  FAQ_JSON_LD,
} from './homePageData';
import { AuthContext } from '../../store/AuthContext';
import { AnalyticsService } from '../../services/AnalyticsService';
import { chooseIntro, Intro } from '../../services/firstLesson';
import { FirstLesson } from './FirstLesson';
import HomePromoSection from './HomePromoSection';
import HomePricingSection from './HomePricingSection';
import HomeReviewsFaqSection from './HomeReviewsFaqSection';
import styles from './HomePage.module.css';

import { usePixzenTheme } from './pixzen/usePixzenTheme';


const HomePage: React.FC = () => {
  usePixzenTheme();
  const intl = useIntl();

  const { isLoggedIn } = React.useContext(AuthContext);
  const { search } = useLocation();
  const [intro, setIntro] = useState<{ variant: Intro; search: string; signedIn: boolean } | null>(null);
  React.useLayoutEffect(() => {
    const variant = chooseIntro(search, isLoggedIn);
    setIntro({ variant, search, signedIn: isLoggedIn });
  }, [search, isLoggedIn]);
  React.useEffect(() => {
    if (intro && intro.search === search && !intro.signedIn && !isLoggedIn) {
      AnalyticsService.trackFirstLesson('exposure');
    }
  }, [intro, search, isLoggedIn]);

  const pageRef = useRef<HTMLDivElement>(null);

  // Global scroll progress micro-bar
  const { scrollYProgress } = useScroll();
  const scrollProgressSpring = useSpring(scrollYProgress, {
    stiffness: 320,
    damping: 32,
    mass: 0.2,
  });

  const [showMobileCta, setShowMobileCta] = useState(false);
  React.useEffect(() => {
    const page = pageRef.current;
    const hero = page?.querySelector('[data-demo="hero"]');
    const lesson = page?.querySelector('#try-phrase');
    const final = page?.querySelector('#final-demo');
    if (!lesson || !final || typeof IntersectionObserver === 'undefined') return;
    // Offer the demo once the hero button is gone, but never over the phrase exercise or next to the final button.
    const observer = new IntersectionObserver(() => {
      const phrase = lesson.getBoundingClientRect();
      setShowMobileCta((!hero || hero.getBoundingClientRect().bottom < 0) &&
        (phrase.top >= window.innerHeight || phrase.bottom <= 0) &&
        final.getBoundingClientRect().top >= window.innerHeight);
    });
    [hero, lesson, final].forEach(element => element && observer.observe(element));
    return () => observer.disconnect();
  }, [intro]);

  return (
    <div className={styles.page} ref={pageRef}>
      <div className="pixzenGrain" aria-hidden="true" />
      <motion.div
        className={styles.scrollProgressBar}
        style={{ scaleX: scrollProgressSpring }}
        aria-hidden="true"
      />

      <SEO
        title={intl.formatMessage({
          id: 'homePage.seo.title',
          defaultMessage: 'Learn English from Content You Love | SubStreamEdu',
        })}
        description={intl.formatMessage({
          id: 'homePage.seo.description',
          defaultMessage:
            'Learn English with movies, YouTube, music, and books. Blur subtitles, delay text by two seconds, and highlight any phrase to translate in context.',
        })}
        canonicalUrl="https://substreamedu.com/"
        jsonLd={ORGANIZATION_JSON_LD}
      />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />

      {intro && (intro.variant === 'phrase' && !isLoggedIn ? <FirstLesson /> : <><HomePromoSection /><FirstLesson embedded /></>)}

      <HomeExplore />
      <HomePricingSection />
      <HomeReviewsFaqSection />

      <HomeFooter />
      <AnimatePresence>
        {showMobileCta && (
          <motion.div
            className={styles.stickyMobileCta}
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          >
            <DemoLink placement="sticky" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default HomePage;
