import React, { FC, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useIntl } from 'react-intl';
import { SUPPORTED_LANGUAGES } from '../../constants/languageConfig';
import { getRecommendedLanguages, getSortedLanguages } from '../../utils/languageUtils';
import { rememberChosenLanguage } from '../../utils/ukraine';
import { ChevronDown, Check } from 'lucide-react';
import styles from './LanguageSelector.module.css';

interface LanguageSelectorProps {
    currentLanguage: string;
    onLanguageSelect: (code: string) => void;
    detectedRegion?: string;
    placement?: 'bottom' | 'top';
}

const LanguageSelector: FC<LanguageSelectorProps> = ({
    currentLanguage,
    onLanguageSelect,
    detectedRegion = 'US',
    placement = 'bottom',
}) => {
    const intl = useIntl();
    const prefersReducedMotion = useReducedMotion();
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    const recommendedLanguages = useMemo(() =>
        getRecommendedLanguages(currentLanguage, detectedRegion),
        [currentLanguage, detectedRegion]
    );

    const allLanguages = useMemo(() =>
        getSortedLanguages(currentLanguage, detectedRegion, navigator.language),
        [currentLanguage, detectedRegion]
    );

    const currentLangConfig = SUPPORTED_LANGUAGES.find(l => l.code === currentLanguage && l.code !== 'en');
    const isLanguageSelected = Boolean(currentLangConfig);

    const handleSelect = (code: string) => {
        if (code === 'en') return;
        rememberChosenLanguage(code);
        onLanguageSelect(code);
        setIsOpen(false);
    };

    return (
        <div className={styles.container} ref={containerRef}>
            <button
                className={styles.button}
                onClick={() => setIsOpen(!isOpen)}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-label={intl.formatMessage({ id: 'selectLanguage', defaultMessage: 'Select language' })}
            >
                <span className={`${styles.currentLang} ${!isLanguageSelected ? styles.notSelected : ''}`}>
                    {isLanguageSelected
                        ? currentLangConfig!.label
                        : intl.formatMessage({ id: 'selectLanguage', defaultMessage: 'Select language' })}
                </span>
                <motion.div
                    className={styles.chevronWrapper}
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={
                        prefersReducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 420, damping: 28, mass: 0.7 }
                    }
                >
                    <ChevronDown size={16} strokeWidth={2.5} className={`${styles.chevronIcon} ${!isLanguageSelected ? styles.notSelectedChevron : ''}`} />
                </motion.div>
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        data-sheet
                        className={`${styles.dropdown} ${placement === 'top' ? styles.dropdownTop : ''}`.trim()}
                        role="listbox"
                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: placement === 'top' ? 6 : -6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: placement === 'top' ? 4 : -4 }}
                        transition={
                            prefersReducedMotion
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 420, damping: 28, mass: 0.7 }
                        }
                        style={{ transformOrigin: placement === 'top' ? 'bottom right' : 'top right' }}
                    >
                        {recommendedLanguages.length > 0 && (
                            <>
                                <div className={styles.sectionTitle}>
                                    {intl.formatMessage({ id: 'recommended', defaultMessage: 'Recommended' })}
                                </div>
                                <ul className={styles.list}>
                                    {recommendedLanguages.map(lang => (
                                        <li key={`rec-${lang.code}`} role="none">
                                            <button
                                                type="button"
                                                className={styles.item}
                                                style={{ width: '100%', border: 'none', background: 'transparent', textAlign: 'left' }}
                                                onClick={() => handleSelect(lang.code)}
                                                role="option"
                                                aria-selected={currentLanguage === lang.code}
                                                dir={lang.dir}
                                            >
                                                <span>{lang.label}</span>
                                                {currentLanguage === lang.code && (
                                                    <span className={styles.checkIcon}><Check size={14} strokeWidth={2.5} /></span>
                                                )}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                                <div className={styles.divider} />
                            </>
                        )}

                        <div className={styles.sectionTitle}>
                            {intl.formatMessage({ id: 'allLanguages', defaultMessage: 'All languages' })}
                        </div>
                        <div className={styles.scrollArea}>
                            <ul className={styles.list}>
                                {allLanguages.map(lang => (
                                    <li key={lang.code} role="none">
                                        <button
                                            type="button"
                                            className={styles.item}
                                            style={{ width: '100%', border: 'none', background: 'transparent', textAlign: 'left' }}
                                            onClick={() => handleSelect(lang.code)}
                                            role="option"
                                            aria-selected={currentLanguage === lang.code}
                                            dir={lang.dir}
                                        >
                                            <span>{lang.label}</span>
                                            {currentLanguage === lang.code && (
                                                <span className={styles.checkIcon}><Check size={14} strokeWidth={2.5} /></span>
                                            )}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div >
    );
};

export default LanguageSelector;
