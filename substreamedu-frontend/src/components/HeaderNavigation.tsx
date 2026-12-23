import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { motion, useDragControls, useReducedMotion } from 'framer-motion';
import { BookOpen, Captions, ChevronDown, Clapperboard, FileText, Music, Video } from 'lucide-react';
import MenuIcon from 'lucide-react/dist/esm/icons/menu';
import X from 'lucide-react/dist/esm/icons/x';
import styles from './Header.module.css';

const materials = [
    ['/videos', 'Videos', Video, ['/demo', '/youtube-demo']],
    ['/movies', 'Movies', Clapperboard, []],
    ['/songs', 'Songs', Music, ['/songs-demo']],
    ['/books', 'Books', BookOpen, []],
    ['/text-paste', 'Texts', FileText, ['/texts-demo']],
    ['/subtitles', 'Subtitles', Captions, ['/subtitles-demo']],
] as const;

interface Props {
    compact: boolean;
    mobile: boolean;
    admin: boolean;
    logout: () => void;
    support: (close: () => void) => React.ReactNode;
}

export function HeaderNavigation({ compact, mobile, admin, logout, support }: Props) {
    const location = useLocation();
    const moviesTab = location.pathname === '/videos' && new URLSearchParams(location.search).get('tab') === 'upload';
    const pathname = moviesTab ? '/movies' : location.pathname;
    const intl = useIntl();
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLDivElement>(null);
    const openedAt = useRef(0);
    const drag = useDragControls();
    const reduceMotion = useReducedMotion();
    const close = () => setOpen(false);
    const menu = intl.formatMessage({ id: 'nav.Menu', defaultMessage: 'Menu' });
    const label = (name: string) => intl.formatMessage({ id: 'nav.' + name, defaultMessage: name });

    useEffect(close, [pathname, compact, mobile]);
    useEffect(() => {
        if (!open) return;
        const button = trigger.current;
        const sheet = panel.current;
        const previousOverflow = document.body.style.overflow;
        if (mobile) {
            document.body.style.overflow = 'hidden';
            sheet?.querySelector('button')?.focus();
        }
        const outside = (event: Event) => {
            if (sheet?.contains(event.target as Node) || button?.contains(event.target as Node)) return;
            if (!mobile) close();
        };
        const keyboard = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                close();
                button?.focus();
            }
            if (mobile && event.key === 'Tab' && sheet) {
                const items = sheet.querySelectorAll<HTMLElement>('a[href],button');
                const first = items[0], last = items[items.length - 1];
                if (document.activeElement === (event.shiftKey ? first : last)) {
                    event.preventDefault();
                    (event.shiftKey ? last : first).focus();
                }
            }
        };
        document.addEventListener('mousedown', outside);
        document.addEventListener('focusin', outside);
        window.addEventListener('keydown', keyboard);
        return () => {
            if (mobile) {
                document.body.style.overflow = previousOverflow;
                button?.focus({ preventScroll: true });
            }
            document.removeEventListener('mousedown', outside);
            document.removeEventListener('focusin', outside);
            window.removeEventListener('keydown', keyboard);
        };
    }, [open, mobile]);

    const matches = (path: string, aliases: readonly string[] = []) =>
        pathname === path || pathname.startsWith(path + '/') || aliases.includes(pathname);
    const selected = (path: string, aliases: readonly string[] = []) =>
        pathname === path || (pathname === '/' && path === '/dashboard') ? 'page' : matches(path, aliases) ? 'location' : undefined;
    const item = mobile ? styles.bottomSheetLink : compact ? styles.dropdownLink : styles.navItem;
    const choose = (path: string) => {
        if (mobile && open && performance.measure) {
            try {
                performance.measure('navigation' + path, { start: openedAt.current });
            } catch {
                // Older WebKit versions lack User Timing Level 3.
            }
        }
        close();
    };
    const link = (path: string, name: string, aliases: string[] = []) => (
        <Link to={path} aria-current={selected(path, aliases)} onClick={() => choose(path)}
            className={item + (matches(path, aliases) ? ' ' + styles.active : '')}>
            {label(name)}
        </Link>
    );
    const group = (
        <div className={styles.materialGrid}>
            {materials.map(([path, name, Icon, aliases]) => (
                <Link key={path} to={path === '/movies' ? '/videos?tab=upload' : path}
                    onClick={() => choose(path)} aria-current={selected(path, aliases)}
                    className={styles.materialLink}>
                    <Icon aria-hidden="true" size={17} strokeWidth={1.75} />{label(name)}
                </Link>
            ))}
        </div>
    );
    const toggle = (
        <button ref={trigger} type="button" aria-expanded={open} aria-controls={open ? 'navigation-panel' : undefined}
            aria-label={compact ? menu : label('Materials')}
            className={compact ? styles.menu : styles.navItem + ' ' + styles.materialTrigger +
                (materials.some(([path, , , aliases]) => matches(path, aliases)) ? ' ' + styles.active : '')}
            onClick={() => {
                if (!open && mobile) openedAt.current = performance.now();
                setOpen(!open);
            }}>
            {compact ? (open ? <X size={20} /> : <MenuIcon size={20} />) :
                <>{label('Materials')}<ChevronDown aria-hidden="true" size={15} /></>}
        </button>
    );
    const destinations = (
        <>
            {link('/dictionary', 'Dictionary', ['/dictionary-demo'])}
            {link('/learning', 'Practice', ['/review-demo'])}
            {link('/groups', 'Classes', ['/lessons', '/teacher'])}
        </>
    );
    const utilities = (
        <>
            <Link to="/telegramBot" className={item} onClick={close} aria-current={selected('/telegramBot')}>
                <FormattedMessage id="nav.Bot" defaultMessage="Telegram Bot" />
            </Link>
            {admin && <Link to="/admin" className={item} onClick={close} aria-current={selected('/admin')}>
                <FormattedMessage id="nav.Admin" defaultMessage="Admin" />
            </Link>}
        </>
    );
    const contents = compact ? (
        <>
            {link('/dashboard', 'Today', ['/'])}
            <div className={styles.materialGroup} role="group" aria-label={label('Materials')}>
                <div className={styles.materialTitle}>{label('Materials')}</div>
                {group}
            </div>
            {destinations}
            <div className={styles.utilities}>
                {utilities}
                {mobile && support(close)}
                <Link to="/profile" className={item} onClick={close} aria-current={selected('/profile')}>
                    <FormattedMessage id="nav.Profile" defaultMessage="Profile" />
                </Link>
                <button type="button" className={mobile ? styles.bottomSheetLogout : styles.logoutLink}
                    onClick={() => { close(); logout(); }}>
                    <FormattedMessage id="nav.Logout" defaultMessage="Log out" />
                </button>
            </div>
        </>
    ) : group;

    return (
        <nav className={compact ? styles.compactNavigation : styles.navigation} aria-label={menu}>
            <div className={styles.dropdown}>
                {toggle}
                {open && !mobile && (
                    <div id="navigation-panel" ref={panel} className={styles.dropdownContent}>{contents}</div>
                )}
            </div>
            {!compact && <>{destinations}<div className={styles.utilities}>{utilities}</div></>}
            {mobile && open && createPortal(
                <>
                    <div className={styles.bottomSheetBackdrop} onClick={close} />
                    <motion.div id="navigation-panel" ref={panel} role="dialog" aria-modal="true" aria-label={menu}
                        className={styles.bottomSheet} drag="y" dragControls={drag} dragListener={false}
                        dragConstraints={{ top: 0 }} dragElastic={{ top: 0, bottom: 0.5 }}
                        onDragEnd={(_, info) => { if (info.offset.y > 80 || info.velocity.y > 400) close(); }}
                        initial={reduceMotion ? false : { y: '100%' }} animate={{ y: 0 }}
                        transition={{ type: 'spring', bounce: 0, duration: 0.25 }}>
                        <div className={styles.sheetTop}>
                            <div className={styles.dragHandleContainer} onPointerDown={event => drag.start(event)}>
                                <div className={styles.dragHandle} />
                            </div>
                            <button type="button" className={styles.menu} onClick={close} aria-label={label('Close')}>
                                <X size={20} />
                            </button>
                        </div>
                        <nav className={styles.bottomSheetNav} aria-label={menu}>{contents}</nav>
                    </motion.div>
                </>, document.body
            )}
        </nav>
    );
}
