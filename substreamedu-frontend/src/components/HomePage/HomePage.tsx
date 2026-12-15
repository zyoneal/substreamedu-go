import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import {
  motion,
  AnimatePresence,
  useScroll,
  useSpring,
  useMotionValueEvent,
} from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { SEO } from '../SEO/SEO';
import {
  ORGANIZATION_JSON_LD,
  FAQ_JSON_LD,
} from './homePageData';
import HomePromoSection from './HomePromoSection';
import HomePricingSection from './HomePricingSection';
import HomeReviewsFaqSection from './HomeReviewsFaqSection';
import styles from './HomePage.module.css';

import { usePixzenTheme } from './pixzen/usePixzenTheme';
import { isUsageLimitsEnabled } from '../../constants/featureFlags';

const HomePage: React.FC = () => {
  usePixzenTheme();
  const intl = useIntl();

  const pageRef = useRef<HTMLDivElement>(null);

  // Global scroll progress micro-bar
  const { scrollYProgress } = useScroll();
  const scrollProgressSpring = useSpring(scrollYProgress, {
    stiffness: 320,
    damping: 32,
    mass: 0.2,
  });

  // Sticky mobile CTA: show after scrolling past ~400px
  const [showMobileCta, setShowMobileCta] = useState(false);
  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    setShowMobileCta(latest > 0.08);
  });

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

      <HomePromoSection />

      <HomePricingSection />
      <HomeReviewsFaqSection />

      {/* Sticky mobile CTA bar — appears after scrolling past hero */}
      <AnimatePresence>
        {showMobileCta && (
          <motion.div
            className={styles.stickyMobileCta}
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          >
            <Link to="/youtube-demo?onboarding=true" className={styles.stickyMobileCtaBtn}>
              {isUsageLimitsEnabled() ? (
                <FormattedMessage
                  id="homePage.mobileCta.limits"
                  defaultMessage="Try free with 100 translations"
                />
              ) : (
                <FormattedMessage
                  id="homePage.mobileCta.beta"
                  defaultMessage="Start free in open beta"
                />
              )}
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default HomePage;
