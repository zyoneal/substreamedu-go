import React, { FC, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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

/** Between the list and the edge of the screen, in pixels. */
const SCREEN_GAP = 12;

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
    const buttonRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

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

    // Wherever the button stands, the list stays on the screen. Its own place is measured without the opening animation.
    useLayoutEffect(() => {
        const list = listRef.current;
        if (!isOpen || !list) return undefined;
        const keepOnScreen = () => {
            const left = (containerRef.current?.getBoundingClientRect().left ?? 0) + list.offsetLeft;
            const furthest = document.documentElement.clientWidth - list.offsetWidth - SCREEN_GAP;
            list.style.translate = `${Math.max(SCREEN_GAP, Math.min(left, furthest)) - left}px`;
        };
        keepOnScreen();
        window.addEventListener('resize', keepOnScreen);
        return () => window.removeEventListener('resize', keepOnScreen);
    }, [isOpen]);

    // The list opens on the chosen language.
    useEffect(() => {
        if (!isOpen) return;
        const list = listRef.current;
        (list?.querySelector<HTMLElement>('[aria-selected="true"]') ?? list?.querySelector<HTMLElement>('[role="option"]'))?.focus({ preventScroll: true });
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
        close();
    };

    const close = () => {
        setIsOpen(false);
        buttonRef.current?.focus();
    };

    /** The keys of a list, as in Radix Select: arrows, Home and End move, a letter jumps, Escape and Tab close. */
    const handleKeyDown = (event: React.KeyboardEvent) => {
        if (!isOpen) {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            setIsOpen(true);
            return;
        }
        if (event.key === 'Tab') return close();
        if (event.key === 'Escape') {
            event.preventDefault();
            return close();
        }
        const options = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
        const current = options.indexOf(document.activeElement as HTMLElement);
        let next = -1;
        if (event.key === 'ArrowDown') next = Math.min(current + 1, options.length - 1);
        else if (event.key === 'ArrowUp') next = Math.max(current - 1, 0);
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = options.length - 1;
        else if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const letter = event.key.toLowerCase();
            const order = [...options.slice(current + 1), ...options.slice(0, current + 1)];
            next = options.indexOf(order.find(option => option.textContent?.trim().toLowerCase().startsWith(letter)) as HTMLElement);
        } else return;
        event.preventDefault();
        options[next]?.focus();
    };

    return (
        <div className={styles.container} ref={containerRef} onKeyDown={handleKeyDown}>
            <button
                ref={buttonRef}
                type="button"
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
                    <ChevronDown size={16} className={`${styles.chevronIcon} ${!isLanguageSelected ? styles.notSelectedChevron : ''}`} />
                </motion.div>
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        data-sheet
                        ref={listRef}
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
                                                tabIndex={-1}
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
                                                tabIndex={-1}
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
