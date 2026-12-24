import React from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage } from 'react-intl';
import { Check, ArrowRight, CreditCard, GraduationCap } from 'lucide-react';
import { isPricingEnabled } from '../../constants/featureFlags';
import styles from './HomePage.module.css';

export const HomePricingSection: React.FC = () => {
  if (!isPricingEnabled()) {
    return null;
  }

  return (
    <section className={styles.pricingSection}>
      <div className={styles.container}>
        <div className={styles.pricingSectionHeader}>
          <h2 className={styles.sectionTitle}>
            <FormattedMessage id="homePage.pricing.sectionTitle" defaultMessage="Plans" />
          </h2>
        </div>

        <div className={styles.pricingGrid}>
          <div className={styles.pricingCard}>
            <div className={styles.pricingHeader}>
              <h3 className={styles.pricingTier}>
                <FormattedMessage id="homePage.pricing.free.title" defaultMessage="Free" />
              </h3>
              <div className={styles.pricingAmount}>
                <span className={styles.pricingPriceNum}>$0</span>
              </div>
            </div>
            <ul className={styles.pricingList}>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.free.feature1"
                  defaultMessage="Up to 100 translations"
                />
              </li>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.free.feature2"
                  defaultMessage="Up to 50 saves to dictionary"
                />
              </li>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.free.feature3"
                  defaultMessage="Contextual AI translation"
                />
              </li>
            </ul>
            <Link to="/login" className={styles.pricingBtnSecondary}>
              <FormattedMessage id="homePage.pricing.free.cta" defaultMessage="Start free" />
            </Link>
          </div>

          <div className={`${styles.pricingCard} ${styles.pricingCardFeatured}`}>
            <div className={styles.pricingHeader}>
              <h3 className={styles.pricingTier}>
                <FormattedMessage id="homePage.pricing.premium.title" defaultMessage="Premium" />
              </h3>
              <div className={styles.pricingAmount}>
                <span className={styles.pricingPriceNum}>$10</span>
                <span className={styles.pricingPeriod}><FormattedMessage id="homePage.pricing.perMonth" defaultMessage="/mo" /></span>
              </div>
            </div>
            <ul className={styles.pricingList}>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.premium.feature1"
                  defaultMessage="Unlimited translations"
                />
              </li>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.premium.feature2"
                  defaultMessage="Unlimited saves to dictionary"
                />
              </li>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.premium.feature3"
                  defaultMessage="Contextual AI translation"
                />
              </li>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.premium.feature3a"
                  defaultMessage="English learning resources: movies, subtitles, videos, songs, books"
                />
              </li>
            </ul>
            <Link to="/subscribe" className={styles.pricingBtnPrimary}>
              <FormattedMessage id="homePage.pricing.premium.cta" defaultMessage="Subscribe" />
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.pricingCard}>
            <div className={styles.pricingHeader}>
              <h3 className={styles.pricingTier}>
                <FormattedMessage id="homePage.pricing.lifetime.title" defaultMessage="Lifetime" />
              </h3>
              <div className={styles.pricingAmount}>
                <span className={styles.pricingOld}>$150</span>
                <span className={styles.pricingPriceNum}>$100</span>
              </div>
            </div>
            <ul className={styles.pricingList}>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.lifetime.feature1"
                  defaultMessage="All premium features forever"
                />
              </li>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.lifetime.feature2"
                  defaultMessage="One-time payment"
                />
              </li>
              <li className={styles.pricingListItem}>
                <Check size={13} className={styles.pricingCheck} aria-hidden="true" />
                <FormattedMessage
                  id="homePage.pricing.lifetime.feature3"
                  defaultMessage="Priority VIP support"
                />
              </li>
            </ul>
            <Link to="/subscribe?plan=lifetime" className={styles.pricingBtnLifetime}>
              <CreditCard size={13} aria-hidden="true" />
              <FormattedMessage
                id="homePage.pricing.lifetime.cta"
                defaultMessage="Buy lifetime access"
              />
            </Link>
          </div>
        </div>

        <div className={styles.teacherPromo}>
          <span className={styles.teacherPromoIcon}>
            <GraduationCap size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <p className={styles.teacherPromoText}>
            <FormattedMessage
              id="homePage.pricing.teacherPromo"
              defaultMessage="Free lifetime access for teachers. Write to {telegramLink}"
              values={{
                telegramLink: (
                  <a
                    href={`https://t.me/x_oneal?text=${encodeURIComponent(
                      `Hi! I'm a teacher. Please give me access. My email: ${
                        typeof window !== 'undefined' ? localStorage.getItem('userEmail') || '' : ''
                      }`,
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.teacherPromoLink}
                  >
                    the founder
                  </a>
                ),
              }}
            />
          </p>
        </div>
      </div>
    </section>
  );
};

export default HomePricingSection;

