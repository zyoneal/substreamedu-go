import React, { useEffect } from 'react';
import { useIntl } from 'react-intl';
import Lightbulb from 'lucide-react/dist/esm/icons/sparkles';
import Bookmark from 'lucide-react/dist/esm/icons/bookmark';
import Check from 'lucide-react/dist/esm/icons/check';
import X from 'lucide-react/dist/esm/icons/x';
import styles from './OnboardingGuideBar.module.css';

export type OnboardingStep = 1 | 2 | 'completed';

interface OnboardingGuideBarProps {
    step: OnboardingStep;
    onDismiss: () => void;
    recommendedWords?: string[];
}

export const OnboardingGuideBar: React.FC<OnboardingGuideBarProps> = ({
    step,
    onDismiss,
    recommendedWords = []
}) => {
    const intl = useIntl();

    useEffect(() => {
        if (step === 'completed') {
            const timer = setTimeout(() => {
                onDismiss();
            }, 6000);
            return () => clearTimeout(timer);
        }
    }, [step, onDismiss]);

    return (
        <aside 
            className={styles.guideBarContainer} 
            data-testid="onboarding-guide-bar"
            aria-label={intl.formatMessage({ id: 'guide.label', defaultMessage: 'Interactive learning guide' })}
        >
            <div className={`${styles.guideCard} ${step === 2 ? styles.step2 : ''} ${step === 'completed' ? styles.completed : ''}`}>
                <div className={styles.cardHeader}>
                    <div className={styles.headerLeft}>
                        {step === 1 && (
                            <>
                                <span className={styles.stepPill}>1 / 2</span>
                                <span className={styles.stepTitle}>
                                    <Lightbulb size={13} className={styles.stepIcon} />
                                    {intl.formatMessage({
                                        id: 'onboarding.step1Title',
                                        defaultMessage: 'Step 1 of 2: Click to Translate'
                                    })}
                                </span>
                            </>
                        )}
                        {step === 2 && (
                            <>
                                <span className={styles.stepPill}>2 / 2</span>
                                <span className={styles.stepTitle}>
                                    <Bookmark size={13} className={styles.stepIcon} />
                                    {intl.formatMessage({
                                        id: 'onboarding.step2Title',
                                        defaultMessage: 'Step 2 of 2: Save to Dictionary'
                                    })}
                                </span>
                            </>
                        )}
                        {step === 'completed' && (
                            <>
                                <span className={`${styles.stepPill} ${styles.stepPillSuccess}`}>
                                    <Check size={11} strokeWidth={3} />
                                </span>
                                <span className={`${styles.stepTitle} ${styles.completedTitle}`}>
                                    <Lightbulb size={13} className={styles.stepIcon} />
                                    {intl.formatMessage({
                                        id: 'onboarding.completedTitle',
                                        defaultMessage: 'First Phrase Saved!'
                                    })}
                                </span>
                            </>
                        )}
                    </div>

                    <div className={styles.headerRight}>
                        {step === 'completed' && (
                            <button
                                type="button"
                                className={styles.actionButton}
                                onClick={onDismiss}
                            >
                                {intl.formatMessage({
                                    id: 'onboarding.gotIt',
                                    defaultMessage: 'Got it!'
                                })}
                            </button>
                        )}
                        <button
                            type="button"
                            className={styles.closeButton}
                            onClick={onDismiss}
                            aria-label={intl.formatMessage({
                                id: 'common.close',
                                defaultMessage: 'Close'
                            })}
                            data-tip={intl.formatMessage({ id: 'guide.dismiss', defaultMessage: 'Dismiss guide' })}
                        >
                            <X size={15} />
                        </button>
                    </div>
                </div>

                <div className={styles.hintText}>
                    {step === 1 && (
                        <>
                            {intl.formatMessage({
                                id: 'onboarding.step1Desc1',
                                defaultMessage: 'Try it now: '
                            })}
                            <strong className={styles.highlightHint}>
                                {intl.formatMessage({
                                    id: 'onboarding.step1Desc2',
                                    defaultMessage: 'highlight or click any word'
                                })}
                            </strong>
                            {intl.formatMessage({
                                id: 'onboarding.step1Desc3',
                                defaultMessage: ' in the subtitles to see its instant translation.'
                            })}
                            {recommendedWords && recommendedWords.length > 0 && (
                                <div className={styles.recommendedWordsWrapper}>
                                    <span className={styles.recommendedWordsLabel}>{intl.formatMessage({ id: 'guide.keyPhrases', defaultMessage: 'Key phrases:' })}</span>
                                    {recommendedWords.map((word) => (
                                        <span key={word} className={styles.recommendedWordChip}>
                                            {word}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                    {step === 2 && (
                        <>
                            {intl.formatMessage({
                                id: 'onboarding.step2Desc1',
                                defaultMessage: 'Awesome! Now click '
                            })}
                            <strong className={styles.highlightHint}>
                                {intl.formatMessage({
                                    id: 'onboarding.step2Desc2',
                                    defaultMessage: '«Save»'
                                })}
                            </strong>
                            {intl.formatMessage({
                                id: 'onboarding.step2Desc3',
                                defaultMessage: ' in the popup to add it to your personal SRS dictionary.'
                            })}
                        </>
                    )}
                    {step === 'completed' && (
                        <>
                            {intl.formatMessage({
                                id: 'onboarding.completedDesc1',
                                defaultMessage: 'Great job! This phrase is now added to your '
                            })}
                            <strong className={styles.highlightHintSuccess}>
                                {intl.formatMessage({
                                    id: 'onboarding.completedDesc2',
                                    defaultMessage: 'spaced repetition deck'
                                })}
                            </strong>
                            {intl.formatMessage({
                                id: 'onboarding.completedDesc3',
                                defaultMessage: ' for smart review!'
                            })}
                        </>
                    )}
                </div>
            </div>
        </aside>
    );
};

export default OnboardingGuideBar;
