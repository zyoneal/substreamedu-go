import React, { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight } from 'lucide-react';
import { PlanCard } from './components/PlanCard';
import { PromoSection } from './components/PromoSection';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { AuthContext } from '../../store/AuthContext';
import { userService } from '../../services/UserService';
import { isPricingEnabled } from '../../constants/featureFlags';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { Block, Shade } from './pile/Block';
import { DISCOUNT, EQUAL_MONTHS, LIFETIME, LIFETIME_BEFORE, MONTH, MOST_MONTHS } from './pile/plans.logic';
import room from '../shared/RoomPage.module.css';
import styles from './pile/Pile.module.css';

/** The first shown sum of months: less than the price for life. */
const FIRST_MONTHS = 6;

/** While the site is in beta: everything it can do lies in one pile, and the price lies on top (Spec 214, DESIGN.md §12). */
function FreePlan() {
    const intl = useIntl();
    // From the floor to the top: each block lies a little aside, so its solid edge is seen.
    const pile: { text: string; shade: Shade; x: number; w: number; z: number }[] = [
        { text: intl.formatMessage({ id: 'plans.teacher', defaultMessage: 'Teacher workspace' }), shade: 'side', x: 6, w: 100, z: 0.5 },
        { text: intl.formatMessage({ id: 'plans.cards', defaultMessage: 'Flashcards' }), shade: 'top', x: 14, w: 74, z: 0 },
        { text: intl.formatMessage({ id: 'plans.dictionary', defaultMessage: 'Dictionary' }), shade: 'side', x: 8, w: 84, z: 0.35 },
        { text: intl.formatMessage({ id: 'plans.translations', defaultMessage: 'Translations' }), shade: 'top', x: 17, w: 62, z: 0 },
    ];
    return (
        <section className={`${room.page} ${room.split}`} data-room="open" aria-labelledby="plans-title">
            <div className={room.panel}>
                <h1 id="plans-title" className={styles.title}>{intl.formatMessage({ id: 'paymentPage.beta.title', defaultMessage: 'Everything is free during beta.' })}</h1>
                <p className={room.lead}>
                    {intl.formatMessage({ id: 'paymentPage.beta.description', defaultMessage: 'Translate phrases, save words, review flashcards and create lessons without limits.' })}
                </p>
                <div>
                    <Link to="/youtube-demo?onboarding=true" className={room.boxButton}>
                        {intl.formatMessage({ id: 'paymentPage.beta.cta', defaultMessage: 'Start learning for free' })}
                        <ArrowRight size={24} aria-hidden="true" />
                    </Link>
                </div>
            </div>
            <div className={`${styles.stage} ${styles.free}`} aria-hidden="true">
                <div className={styles.world}>
                    {pile.map(({ text, shade, x, w, z }, index) => (
                        <Block key={shade + index} shade={shade} className={styles.fall} place={{ '--i': index, '--x': x, '--y': index, '--z': z, '--w': w, '--h': 1, '--d': 2.4 }}>{text}</Block>
                    ))}
                    <Block shade="front" className={`${styles.fall} ${styles.zero}`} place={{ '--i': pile.length, '--x': 24, '--y': pile.length, '--z': 0.2, '--w': 46, '--h': 2.1, '--d': 1.8 }}>$0</Block>
                </div>
            </div>
        </section>
    );
}

/** Plans as solid blocks: one for every month beside the one for life. */
const SubscribePage: React.FC = () => {
    usePixzenTheme();
    useRoomHeader('open');
    const intl = useIntl();
    const { isLoggedIn } = useContext(AuthContext);
    const [isPremium, setIsPremium] = useState(false);
    const [months, setMonths] = useState(FIRST_MONTHS);

    useEffect(() => {
        if (!isLoggedIn) {
            setIsPremium(false);
            return;
        }
        let cancelled = false;
        userService
            .getCabinetInfo()
            .then((response) => {
                if (!cancelled) {
                    setIsPremium(Boolean(response.data?.isPremium));
                }
            })
            .catch(() => {
                // Keep default non-premium state if cabinet info cannot be loaded.
            });
        return () => {
            cancelled = true;
        };
    }, [isLoggedIn]);

    if (!isPricingEnabled()) return <FreePlan />;

    const active = {
        isActive: isPremium,
        activeText: intl.formatMessage({ id: 'paymentPage.alreadyActive', defaultMessage: 'Already active' }),
    };

    return (
        <section className={`${room.page} ${room.split}`} data-room="open" aria-labelledby="plans-title">
            <div className={room.panel}>
                <h1 id="plans-title" className={styles.title}>{intl.formatMessage({ id: 'paymentPage.title', defaultMessage: 'Get full access to your learning potential.' })}</h1>
                <p className={room.lead}>
                    {intl.formatMessage({ id: 'paymentPage.description', defaultMessage: 'Experience the future of language learning with our advanced AI-driven tools. Choose a plan that matches your ambition.' })}
                </p>
                <label className={styles.months}>
                    <span>
                        {intl.formatMessage({ id: 'plans.months', defaultMessage: '{count, plural, one {# month} other {# months}} of Premium' }, { count: months })}
                        <strong>${months * MONTH}</strong>
                    </span>
                    <input type="range" min={1} max={MOST_MONTHS} value={months} onChange={event => setMonths(Number(event.target.value))} />
                </label>
                {!isPremium && <PromoSection />}
                <p className={styles.teacher}>
                    <FormattedMessage
                        id="homePage.pricing.teacherPromo"
                        defaultMessage="Free lifetime access for teachers! Just write to {telegramLink}"
                        values={{
                            telegramLink: (
                                <a
                                    href={`https://t.me/x_oneal?text=${encodeURIComponent(
                                        `Hi! I'm a teacher. Please give me access. My email: ${localStorage.getItem('userEmail') || ''}`
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    {intl.formatMessage({ id: 'plans.founder', defaultMessage: 'the founder' })}
                                </a>
                            ),
                        }}
                    />
                </p>
            </div>

            <div className={styles.view}>
                <div className={`${styles.stage} ${styles.weigh}`} aria-hidden="true">
                    <div className={styles.world}>
                        {Array.from({ length: MOST_MONTHS }, (_, month) => (
                            <Block key={month} shade={month % 2 ? 'top' : 'side'} className={`${styles.month} ${month < months ? '' : styles.off}`} place={{ '--x': 5, '--y': month, '--w': 32, '--h': 1, '--d': 5 }}>${MONTH}</Block>
                        ))}
                        <Block shade="front" className={styles.life} place={{ '--x': 53, '--y': 0, '--w': 32, '--h': EQUAL_MONTHS, '--d': 5 }}>${LIFETIME}</Block>
                    </div>
                </div>
                <div className={styles.plans}>
                    <PlanCard
                        {...active}
                        name={intl.formatMessage({ id: 'paymentPage.premium.name', defaultMessage: 'PREMIUM' })}
                        price={`$${MONTH}`}
                        period={intl.formatMessage({ id: 'plans.perMonth', defaultMessage: '/ mo' })}
                        badge={intl.formatMessage({ id: 'paymentPage.premium.badge', defaultMessage: 'POPULAR' })}
                        features={[
                            intl.formatMessage({ id: 'paymentPage.premium.feature1', defaultMessage: 'Unlimited translations' }),
                            intl.formatMessage({ id: 'paymentPage.premium.feature2', defaultMessage: 'Unlimited dictionary' }),
                            intl.formatMessage({ id: 'paymentPage.premium.feature3', defaultMessage: 'Contextual AI' }),
                        ]}
                        ctaText={intl.formatMessage({ id: 'paymentPage.premium.cta', defaultMessage: 'Get Started' })}
                        ctaLink="https://t.me/x_oneal?text=Hello,%20I%20want%20to%20purchase%20the%20Premium%20plan%20for%201%20month."
                    />
                    <PlanCard
                        {...active}
                        name={intl.formatMessage({ id: 'paymentPage.lifetime.name', defaultMessage: 'LIFETIME' })}
                        price={`$${LIFETIME}`}
                        oldPrice={`$${LIFETIME_BEFORE}`}
                        period={intl.formatMessage({ id: 'plans.once', defaultMessage: '/ one-time' })}
                        badge={`-${DISCOUNT}%`}
                        features={[
                            intl.formatMessage({ id: 'paymentPage.lifetime.feature1', defaultMessage: 'Forever access' }),
                            intl.formatMessage({ id: 'paymentPage.lifetime.feature2', defaultMessage: 'One-time payment' }),
                            intl.formatMessage({ id: 'paymentPage.lifetime.feature3', defaultMessage: 'Priority support' }),
                        ]}
                        ctaText={intl.formatMessage({ id: 'paymentPage.lifetime.cta', defaultMessage: 'Buy Lifetime' })}
                        ctaLink="https://t.me/x_oneal?text=Hello,%20I%20want%20to%20purchase%20the%20Lifetime%20plan."
                    />
                </div>
            </div>
        </section>
    );
};

export default SubscribePage;
