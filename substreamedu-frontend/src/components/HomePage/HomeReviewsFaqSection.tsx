import React, { useState, useEffect, useCallback } from 'react';
import { DemoLink } from './DemoLink';
import { FormattedMessage, useIntl } from 'react-intl';
import { motion, AnimatePresence } from 'framer-motion';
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
      <section id="faq" className={styles.faqSection}>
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
                  <h3 className={styles.faqHeading}>
                    <button
                      id={`faq-question-${idx}`}
                      type="button"
                      className={styles.faqQuestion}
                      onClick={() => handleToggle(idx)}
                      aria-expanded={openIndexes[idx]}
                      aria-controls={openIndexes[idx] ? `faq-answer-${idx}` : undefined}
                    >
                      <span>{item.q}</span>
                      <span aria-hidden="true" className={`${styles.faqToggle} ${openIndexes[idx] ? styles.faqToggleOpen : ''}`}>
                        {openIndexes[idx] ? '−' : '+'}
                      </span>
                    </button>
                  </h3>
                  <AnimatePresence initial={false}>
                    {openIndexes[idx] && (
                      <motion.div
                        id={`faq-answer-${idx}`}
                        role="region"
                        aria-labelledby={`faq-question-${idx}`}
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

      <section id="final-demo" className={styles.ctaSection}>
        <div className={styles.container}>
          <div className={styles.ctaInner}>
            <h2 className={styles.ctaTitle}>
              <FormattedMessage
                id="homePage.cta.title"
                defaultMessage="Learn English from the content you already enjoy."
              />
            </h2>
            <DemoLink placement="final" />
          </div>
        </div>
      </section>
    </>
  );
};

export default HomeReviewsFaqSection;

