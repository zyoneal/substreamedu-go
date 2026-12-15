import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { buildFaqItems } from './homePageData';
import styles from './HomePage.module.css';

export const HomeReviewsFaqSection: React.FC = () => {
  const intl = useIntl();
  const faqItems = buildFaqItems(intl);

  const [openIndexes, setOpenIndexes] = useState<boolean[]>(Array(faqItems.length).fill(false));
  useEffect(() => {
    setOpenIndexes(Array(faqItems.length).fill(false));
  }, [faqItems.length]);

  const handleToggle = useCallback((idx: number) => {
    setOpenIndexes((prev) => prev.map((open, i) => (i === idx ? !open : open)));
  }, []);

  return (
    <>
      <section className={styles.faqSection}>
        <div className={styles.container}>
          <div className={styles.faqGrid}>
            <div className={styles.faqHeaderCol}>
              <h2 className={styles.sectionTitle}>
                <FormattedMessage
                  id="homePage.faq.sectionTitle"
                  defaultMessage="Questions and answers"
                />
              </h2>
            </div>

            <div className={styles.faqList}>
              {faqItems.map((item, idx) => (
                <div key={idx} className={styles.faqItem}>
                  <button
                    type="button"
                    className={styles.faqQuestion}
                    onClick={() => handleToggle(idx)}
                    aria-expanded={openIndexes[idx]}
                    aria-controls={`faq-answer-${idx}`}
                  >
                    <span>{item.q}</span>
                    <span className={`${styles.faqToggle} ${openIndexes[idx] ? styles.faqToggleOpen : ''}`}>
                      {openIndexes[idx] ? '−' : '+'}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {openIndexes[idx] && (
                      <motion.div
                        id={`faq-answer-${idx}`}
                        variants={{
                          open: {
                            opacity: 1,
                            height: 'auto',
                            transition: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
                          },
                          collapsed: {
                            opacity: 0,
                            height: 0,
                            transition: { duration: 0.15, ease: [0.4, 0, 1, 1] },
                          },
                        }}
                        initial="collapsed"
                        animate="open"
                        exit="collapsed"
                        className={styles.faqAnswer}
                      >
                        <div className={styles.faqAnswerText}>{item.a}</div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className={styles.ctaSection}>
        <div className={styles.container}>
          <div className={styles.ctaInner}>
            <h2 className={styles.ctaTitle}>
              <FormattedMessage
                id="homePage.cta.title"
                defaultMessage="Learn English from the content you already enjoy."
              />
            </h2>
            <Link to="/login" className={`${styles.btnPrimary} ${styles.ctaBtn}`}>
              <FormattedMessage id="homePage.cta.button" defaultMessage="Start free" />
              <ArrowRight size={14} className={styles.btnIcon} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
};

export default HomeReviewsFaqSection;

