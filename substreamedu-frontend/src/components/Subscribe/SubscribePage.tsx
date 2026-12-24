import React, { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { GraduationCap } from 'lucide-react';
import { PlanCard } from './components/PlanCard';
import { PromoSection } from './components/PromoSection';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { AuthContext } from '../../store/AuthContext';
import { userService } from '../../services/UserService';
import { isPricingEnabled } from '../../constants/featureFlags';
import styles from './styles/layout.module.css';

const SubscribePage: React.FC = () => {
    usePixzenTheme();
    const intl = useIntl();
    const { isLoggedIn } = useContext(AuthContext);
    const [isPremium, setIsPremium] = useState(false);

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

    const plans = [
        {
            name: intl.formatMessage({ id: 'paymentPage.premium.name', defaultMessage: 'PREMIUM' }),
            price: '$10',
            period: '/ mo',
            features: [
                intl.formatMessage({ id: 'paymentPage.premium.feature1', defaultMessage: 'Unlimited translations' }),
                intl.formatMessage({ id: 'paymentPage.premium.feature2', defaultMessage: 'Unlimited dictionary' }),
                intl.formatMessage({ id: 'paymentPage.premium.feature3', defaultMessage: 'Contextual AI' }),
            ],
            highlight: true,
            badge: intl.formatMessage({ id: 'paymentPage.premium.badge', defaultMessage: 'POPULAR' }),
            cta: {
                text: intl.formatMessage({ id: 'paymentPage.premium.cta', defaultMessage: 'Get Started' }),
                link: 'https://t.me/x_oneal?text=Hello,%20I%20want%20to%20purchase%20the%20Premium%20plan%20for%201%20month.',
            },
        },
        {
            name: intl.formatMessage({ id: 'paymentPage.lifetime.name', defaultMessage: 'LIFETIME' }),
            price: '$100',
            oldPrice: '$156',
            period: '/ one-time',
            features: [
                intl.formatMessage({ id: 'paymentPage.lifetime.feature1', defaultMessage: 'Forever access' }),
                intl.formatMessage({ id: 'paymentPage.lifetime.feature2', defaultMessage: 'One-time payment' }),
                intl.formatMessage({ id: 'paymentPage.lifetime.feature3', defaultMessage: 'Priority support' }),
            ],
            highlight: false,
            badge: '-36%',
            cta: {
                text: intl.formatMessage({ id: 'paymentPage.lifetime.cta', defaultMessage: 'Buy Lifetime' }),
                link: 'https://t.me/x_oneal?text=Hello,%20I%20want%20to%20purchase%20the%20Lifetime%20plan.',
            },
        },
    ];

    if (!isPricingEnabled()) {
        return (
            <div className={styles.themeContainer}>
                <div className="pixzenGrain" aria-hidden="true" />
                <main className={styles.mainContent}>
                    <section className={styles.heroSection}>
                        <div className={styles.heroContent}>
                            <div className={styles.headerGroup}>
                                <span className={styles.eyebrow}>{intl.formatMessage({ id: 'paymentPage.beta.eyebrow', defaultMessage: 'OPEN BETA' })}</span>
                                <h1 className={styles.displayTitle}>
                                    {intl.formatMessage({ id: 'paymentPage.beta.title', defaultMessage: 'Everything is free during beta.' })}
                                </h1>
                            </div>
                            <p className={styles.description}>
                                {intl.formatMessage({ id: 'paymentPage.beta.description', defaultMessage: 'Paid plans and usage limits are paused while SubStreamEdu is in open beta. Enjoy unlimited contextual AI translations, dictionary saves, FSRS flashcards, and teacher workspaces at no cost.' })}
                            </p>
                            <Link to="/youtube-demo?onboarding=true" className={styles.teacherBannerLink}>
                                {intl.formatMessage({ id: 'paymentPage.beta.cta', defaultMessage: 'Start learning for free' })}
                            </Link>
                        </div>
                    </section>
                </main>
            </div>
        );
    }

    return (
        <div className={styles.themeContainer}>
            <div className="pixzenGrain" aria-hidden="true" />
            <main className={styles.mainContent}>
                <section className={styles.heroSection}>
                    <div className={styles.heroContent}>
                        <div className={styles.headerGroup}>
                            <span className={styles.eyebrow}>{intl.formatMessage({ id: 'paymentPage.eyebrow', defaultMessage: 'PLANS & PRICING' })}</span>
                            <h1 className={styles.displayTitle}>
                                <FormattedMessage
                                    id="paymentPage.title"
                                    defaultMessage="Get full access to your learning potential."
                                />
                            </h1>
                        </div>
                        <p className={styles.description}>
                            <FormattedMessage
                                id="paymentPage.description"
                                defaultMessage="Experience the future of language learning with our advanced AI-driven tools. Choose a plan that matches your ambition."
                            />
                        </p>
                    </div>
                </section>

                <section id="pricing" className={styles.pricingSection}>
                    <div className={styles.plansGrid}>
                        {plans.map((plan) => (
                            <PlanCard
                                key={plan.name}
                                name={plan.name}
                                price={plan.price}
                                period={plan.period}
                                oldPrice={plan.oldPrice}
                                features={plan.features}
                                ctaText={plan.cta.text}
                                ctaLink={plan.cta.link}
                                highlight={plan.highlight}
                                badge={plan.badge}
                                isActive={isPremium}
                                activeText={intl.formatMessage({
                                    id: 'paymentPage.alreadyActive',
                                    defaultMessage: 'Already active',
                                })}
                            />
                        ))}
                    </div>

                    <div className={styles.teacherPromo}>
                        <span className={styles.teacherPromoIcon} aria-hidden="true">
                            <GraduationCap size={18} />
                        </span>
                        <p className={styles.teacherPromoText}>
                            <FormattedMessage
                                id="homePage.pricing.teacherPromo"
                                defaultMessage="Free lifetime access for teachers! Just write to {telegramLink}"
                                values={{
                                    telegramLink: (
                                        <a
                                            href={`https://t.me/x_oneal?text=${encodeURIComponent(
                                                `Hi! I'm a teacher. Please give me access. My email: ${
                                                    typeof window !== 'undefined'
                                                        ? localStorage.getItem('userEmail') || ''
                                                        : ''
                                                }`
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

                    {!isPremium && <PromoSection />}
                </section>
            </main>
        </div>
    );
};

export default SubscribePage;
