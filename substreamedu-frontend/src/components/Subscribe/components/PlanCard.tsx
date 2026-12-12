import React from 'react';
import { Check } from 'lucide-react';
import styles from '../styles/layout.module.css';

interface PlanProps {
    name: string;
    price: string;
    period: string;
    oldPrice?: string;
    features: string[];
    ctaText: string;
    ctaLink: string;
    highlight: boolean;
    badge?: string;
    isActive?: boolean;
    activeText?: string;
}

export const PlanCard: React.FC<PlanProps> = ({
    name,
    price,
    period,
    oldPrice,
    features,
    ctaText,
    ctaLink,
    highlight,
    badge,
    isActive = false,
    activeText = 'Already active',
}) => {
    return (
        <div className={`${styles.card} ${highlight ? styles.highlight : ''}`}>
            {badge && (
                <div className={`${styles.badge} ${highlight ? styles.badgeHighlight : styles.badgeRegular}`}>
                    {badge}
                </div>
            )}

            <div className={styles.cardHeader}>
                <h3 className={styles.planName}>{name}</h3>
                <div className={styles.planPrice}>
                    {oldPrice && <span className={styles.oldPrice}>{oldPrice}</span>}
                    <span className={styles.priceValue}>{price}</span>
                    <span className={styles.pricePeriod}>{period}</span>
                </div>
            </div>

            <ul className={styles.features}>
                {features.map((feat, i) => (
                    <li key={i} className={styles.featureItem}>
                        <Check size={16} className={styles.check} strokeWidth={2.5} aria-hidden="true" />
                        <span>{feat}</span>
                    </li>
                ))}
            </ul>

            {isActive ? (
                <div className={`${styles.button} ${styles.buttonActive}`} role="status">
                    <Check size={16} strokeWidth={2.25} aria-hidden="true" />
                    <span>{activeText}</span>
                </div>
            ) : (
                <a
                    href={ctaLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${styles.button} ${highlight ? styles.buttonPrimary : styles.buttonSecondary}`}
                >
                    {ctaText}
                </a>
            )}
        </div>
    );
};
