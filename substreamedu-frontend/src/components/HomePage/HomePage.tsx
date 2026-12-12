import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage } from 'react-intl';
import {
  motion,
  AnimatePresence,
  useScroll,
  useSpring,
  useMotionValueEvent,
} from 'framer-motion';
import { ArrowRight, BookOpen, Film, Play, Music } from 'lucide-react';
import { SEO } from '../SEO/SEO';
import ScrollingTextWall from './ScrollingTextWall';
import HeroCinemaPlayer from './HeroCinemaPlayer';
import {
  SOURCE_ITEMS,
  MANIFESTO_TEXT,
  FEATURES,
  ORGANIZATION_JSON_LD,
  FAQ_JSON_LD,
} from './homePageData';
import HomeInteractiveDemoSection from './HomeInteractiveDemoSection';
import HomePricingSection from './HomePricingSection';
import HomeReviewsFaqSection from './HomeReviewsFaqSection';
import HomeDemoModal from './HomeDemoModal';
import styles from './HomePage.module.css';

import { usePixzenTheme } from './pixzen/usePixzenTheme';
import ManifestoReveal from './pixzen/ManifestoReveal';

const HomePage: React.FC = () => {
  usePixzenTheme();

  const pageRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);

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
        title="Learn English with Movies & Music | SubStreamEdu"
        description="Learn English with movies, music, and interactive subtitles. Highlight any phrase to build your smart spaced-repetition dictionary."
        canonicalUrl="https://substreamedu.com/"
        jsonLd={ORGANIZATION_JSON_LD}
      />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />

      <section className={styles.hero} ref={heroRef}>
        <div className={styles.heroLayout}>
          <div className={styles.heroContent}>
            <h1 className={styles.heroTitle}>
              Learn English from movies, music, and books.
            </h1>

            <p className={styles.heroSub}>
              Listen to native speech before reading. Blur subtitles, delay text by two seconds, and
              highlight any phrase to translate in context.
            </p>

            <div className={styles.heroActions}>
              <Link
                to="/youtube-demo?onboarding=true"
                className={styles.btnPrimary}
                data-cursor="action"
                data-cursor-text="Try Free"
              >
                Try with a YouTube video
                <ArrowRight size={14} className={styles.btnIcon} aria-hidden="true" />
              </Link>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => setIsDemoModalOpen(true)}
                data-cursor="action"
                data-cursor-text="Video Walkthrough"
              >
                <Play size={14} className={styles.btnIcon} aria-hidden="true" />
                Watch demo
              </button>
            </div>

            <p className={styles.heroMetaNote}>
              Includes 100 free contextual translations on signup.
            </p>

            <HeroCinemaPlayer />
          </div>

          <div
            className={styles.heroWallContainer}
            data-cursor="stream"
            data-cursor-text="Cinema Stream"
          >
            <ScrollingTextWall />
          </div>
        </div>
      </section>

      <section className={styles.sourcesStrip} aria-label="Supported content sources">
        <div className={styles.container}>
          <ul className={styles.sourcesList}>
            {SOURCE_ITEMS.map((item) => (
              <li key={item.label} className={styles.sourcesListItem}>
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.manifestoSection}>
        <div className={styles.container}>
          <h2 className={styles.manifestoLabel}>Method</h2>
          <ManifestoReveal text={MANIFESTO_TEXT} />
        </div>
      </section>

      <section className={styles.featureSection}>
        <div className={styles.container}>
          <div className={styles.featureGrid}>
            {FEATURES.map((item, idx) => (
              <div key={idx} className={styles.featureCard}>
                <span className={styles.featureCardIcon}>{item.icon}</span>
                <h3 className={styles.featureCardTitle}>{item.title}</h3>
                <p className={styles.featureCardDesc}>{item.desc}</p>
                <div className={styles.featureCardArtifact}>{item.artifact}</div>
              </div>
            ))}
          </div>

          <div className={styles.tryDemoDock} data-testid="hero-demo-dock">
            <span className={styles.tryDemoDockLabel}>
              <FormattedMessage
                id="homePage.hero.interactiveDemosShort"
                defaultMessage="Interactive Demos"
              />
            </span>
            <div className={styles.tryDemoDockLinks}>
              <Link to="/youtube-demo" className={styles.tryDemoDockItem}>
                <Film size={14} aria-hidden="true" />
                <FormattedMessage id="homePage.hero.demoMovieTitle" defaultMessage="Movie Player" />
              </Link>
              <Link to="/songs-demo" className={styles.tryDemoDockItem}>
                <Music size={14} aria-hidden="true" />
                <FormattedMessage id="homePage.hero.demoMusicTitle" defaultMessage="Synced Lyrics" />
              </Link>
              <Link to="/texts-demo" className={styles.tryDemoDockItem}>
                <BookOpen size={14} aria-hidden="true" />
                <FormattedMessage id="homePage.hero.demoStoriesTitle" defaultMessage="AI Stories" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <HomeInteractiveDemoSection />
      <HomePricingSection />
      <HomeReviewsFaqSection />

      <HomeDemoModal isOpen={isDemoModalOpen} onClose={() => setIsDemoModalOpen(false)} />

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
              Try free with 100 translations
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default HomePage;
