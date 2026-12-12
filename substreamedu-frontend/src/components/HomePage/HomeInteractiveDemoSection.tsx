import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useIntl, FormattedMessage } from 'react-intl';
import { Check, ArrowRight, Plus, X, MousePointer, Eye } from 'lucide-react';
import { AuthService } from '../../services/AuthService';
import { GuestLimitService } from '../../services/GuestLimitService';
import styles from './HomePage.module.css';

export const HomeInteractiveDemoSection: React.FC = () => {
  const intl = useIntl();
  const [isSubtitleRevealed, setIsSubtitleRevealed] = useState(false);
  const [isDemoWordAdded, setIsDemoWordAdded] = useState(false);

  return (
    <section className={styles.demoSection}>
      <div className={styles.container}>
        <div className={styles.demoLayout}>
          <div className={styles.demoText}>
            <h2 className={styles.sectionTitle}>
              Highlight any phrase to translate it in context and save it to your dictionary.
            </h2>
          </div>

          <div className={styles.subtitleDemo}>
            <div className={styles.demoHeaderRow}>
              <span className={styles.subtitleDemoLabel}>Active listening demo</span>
              <span className={styles.demoCursorBadge}>
                <MousePointer size={11} strokeWidth={1.75} aria-hidden="true" />
                <span>Drag &amp; Highlight</span>
              </span>
            </div>

            <button
              type="button"
              className={`${styles.subtitleLineBlurred} ${
                isSubtitleRevealed ? styles.subtitleLineUnblurredActive : ''
              }`}
              style={{ width: '100%', textAlign: 'left', border: 'none', background: 'transparent' }}
              onClick={() => setIsSubtitleRevealed((prev) => !prev)}
              aria-pressed={isSubtitleRevealed}
              title={isSubtitleRevealed ? 'Blur subtitle line' : 'Reveal subtitle line'}
              data-cursor="reveal"
            >
              <Eye size={12} strokeWidth={1.75} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
              We should probably take it for granted at this point.
            </button>

            <div className={styles.subtitleLineRevealed}>
              Hey relax, it&apos;s{' '}
              <span className={styles.selectedPhrase} data-cursor="drag" data-cursor-text="Drag phrase">
                no problem
                <span className={styles.selectionCursor} />
              </span>
              , I&apos;ll take care of it.
            </div>

            <div className={styles.translationPopup}>
              <div className={styles.translationHeader}>
                <span className={styles.translationWord}>no problem</span>
                <span className={styles.translationType}>
                  <FormattedMessage id="homePage.demo.phraseType" defaultMessage="full phrase / idiom" />
                </span>
              </div>
              <span className={styles.translationMeaning}>
                <FormattedMessage id="homePage.demo.phraseMeaning" defaultMessage="без проблем" />
              </span>
              <button
                className={`${styles.addToDictBtn} ${isDemoWordAdded ? styles.addToDictBtnSaved : ''}`}
                type="button"
                onClick={() => {
                  if (!AuthService.getUserEmail()) {
                    GuestLimitService.setPendingSaveWord({
                      resourceName: 'Active Listening Demo',
                      highlightedText: 'no problem',
                      context: "Hey relax, it's no problem, I'll take care of it.",
                      translation: "no problem / you're welcome",
                      definition: 'used to say that something is easy to do or that one is happy to do it',
                      returnUrl: '/youtube-demo',
                    });
                    GuestLimitService.triggerGuestSavePrompt();
                    setIsDemoWordAdded(true);
                  } else {
                    setIsDemoWordAdded((prev) => !prev);
                  }
                }}
              >
                {isDemoWordAdded ? (
                  <>
                    <Check size={12} strokeWidth={2.5} />
                    <span>Saved to Dictionary</span>
                  </>
                ) : (
                  <>
                    <Plus size={12} />
                    <FormattedMessage id="homePage.demo.addToDict" defaultMessage="Add to Dictionary" />
                  </>
                )}
              </button>
            </div>

            <div className={styles.demoComparison}>
              <div className={styles.demoComparisonItem}>
                <span className={styles.demoCompNegative}>
                  <X size={12} strokeWidth={2.5} className={styles.demoCompNegativeIcon} />
                  <span>
                    <FormattedMessage
                      id="homePage.demo.compNegative"
                      defaultMessage='Single-word click: "problem" (loses idiom meaning)'
                    />
                  </span>
                </span>
              </div>
              <div className={styles.demoComparisonItem}>
                <span className={styles.demoCompPositive}>
                  <Check size={12} strokeWidth={2.5} className={styles.demoCompPositiveIcon} />
                  <span>
                    <FormattedMessage
                      id="homePage.demo.compPositive"
                      defaultMessage='Cursor selection: "no problem" → "{meaning}"'
                      values={{
                        meaning: intl.formatMessage({
                          id: 'homePage.demo.phraseMeaning',
                          defaultMessage: 'без проблем',
                        }),
                      }}
                    />
                  </span>
                </span>
              </div>
            </div>

            <div className={styles.demoCtaRow}>
              <Link to="/youtube-demo" className={styles.demoCtaButton}>
                <span>Try interactive player with movie scene &amp; subtitles</span>
                <ArrowRight size={14} className={styles.demoCtaArrow} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HomeInteractiveDemoSection;

