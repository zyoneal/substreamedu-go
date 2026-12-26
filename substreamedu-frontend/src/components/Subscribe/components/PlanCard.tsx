import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import room from '../../shared/RoomPage.module.css';
import styles from '../pile/Pile.module.css';

interface PlanProps {
    name: string;
    price: string;
    period: string;
    oldPrice?: string;
    features: string[];
    ctaText: string;
    ctaLink: string;
    badge?: string;
    isActive: boolean;
    activeText: string;
}

/** What a pile of blocks costs and gives: stands under it. */
export const PlanCard: React.FC<PlanProps> = ({ name, price, period, oldPrice, features, ctaText, ctaLink, badge, isActive, activeText }) => (
    <div className={styles.plan}>
        <h2>{name}{badge && <small>{badge}</small>}</h2>
        <p className={styles.price}>
            {oldPrice && <s>{oldPrice}</s>}
            <strong>{price}</strong>
            <span>{period}</span>
        </p>
        <ul>{features.map(feature => <li key={feature}>{feature}</li>)}</ul>
        {isActive ? (
            <div className={styles.active} role="status"><Check size={22} aria-hidden="true" />{activeText}</div>
        ) : (
            <a href={ctaLink} target="_blank" rel="noopener noreferrer" className={room.boxButton}>
                {ctaText}<ArrowRight size={22} aria-hidden="true" />
            </a>
        )}
    </div>
);
