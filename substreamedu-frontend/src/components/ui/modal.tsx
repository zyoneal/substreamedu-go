import React, { createContext, useContext, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useIntl } from 'react-intl';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import styles from './modal.module.css';

/** The header names the window when no ariaLabel is given. */
const TitleId = createContext<string | undefined>(undefined);

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

/** The color of the window: the room it belongs to, or `danger` for what cannot be undone. */
export type ModalTone = 'word' | 'danger' | 'film' | 'video' | 'book' | 'song' | 'memory' | 'city' | 'open' | 'class';

export interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    children: React.ReactNode;
    size?: ModalSize;
    tone?: ModalTone;
    /** For the sheet inside the solid, never for the solid itself. */
    className?: string;
    style?: React.CSSProperties;
    closeOnBackdropClick?: boolean;
    closeOnEscape?: boolean;
    ariaLabel?: string;
    ariaDescribedBy?: string;
}

export const Modal: React.FC<ModalProps> & {
    Header: typeof ModalHeader;
    Body: typeof ModalBody;
    Footer: typeof ModalFooter;
} = ({
    isOpen,
    onClose,
    children,
    size = 'md',
    tone = 'word',
    className = '',
    style,
    closeOnBackdropClick = true,
    closeOnEscape = true,
    ariaLabel,
    ariaDescribedBy,
}) => {
    const ref = useDialog(isOpen, onClose, closeOnEscape);
    const titleId = useId();
    // Over a film in full screen only its own children are visible. The place is kept while the window is open.
    const home = useRef<Element | null>(null);
    if (isOpen) home.current ??= document.fullscreenElement ?? document.body;
    const isStill = useReducedMotion();
    // Closed, the solid lies with its upper side to the reader: a bar that opens into the window (Spec 212).
    const closed = { rotateX: -90, y: -48 };

    if (typeof document === 'undefined') return null;

    const sizeClass = {
        sm: styles.sizeSm,
        md: styles.sizeMd,
        lg: styles.sizeLg,
        xl: styles.sizeXl,
        '2xl': styles.size2xl,
        full: styles.sizeFull,
    }[size];

    return createPortal(
        <AnimatePresence onExitComplete={() => { home.current = null; }}>
            {isOpen && (
                <motion.div
                    key="modal-backdrop"
                    ref={ref}
                    className={styles.backdrop}
                    onClick={closeOnBackdropClick ? onClose : undefined}
                    role="dialog"
                    aria-modal="true"
                    aria-label={ariaLabel}
                    aria-labelledby={ariaLabel ? undefined : titleId}
                    aria-describedby={ariaDescribedBy}
                    data-testid="modal-backdrop"
                    // While it folds up nothing in it can be pressed: a second click must not delete twice.
                    variants={{ closed: { pointerEvents: 'none' }, open: { pointerEvents: 'auto' } }}
                    initial="closed"
                    animate="open"
                    exit="closed"
                >
                    {/* The page goes dark behind the solid: opacity on the solid itself would make it flat. */}
                    <motion.div
                        className={styles.scrim}
                        variants={{ closed: { opacity: 0 }, open: { opacity: 1 } }}
                        transition={{ duration: isStill ? 0 : 0.2 }}
                    />
                    <div
                        className={`${styles.place} ${sizeClass}`}
                        data-tone={tone}
                        onClick={(e) => e.stopPropagation()}
                        data-testid="modal-container"
                    >
                        <motion.div
                            className={styles.solid}
                            initial={isStill ? false : closed}
                            animate={{ rotateX: 0, y: 0, transition: { duration: 0.46, ease: [0.3, 0.9, 0.3, 1.04] } }}
                            exit={isStill ? undefined : { rotateX: -90, y: '-100vh', transition: { duration: 0.26, ease: [0.5, 0, 0.9, 0.6] } }}
                        >
                            <div className={styles.back} />
                            <div className={styles.top} />
                            <div className={styles.side} />
                            <div className={`${styles.sheet} ${className}`.trim()} style={style}>
                                <TitleId.Provider value={titleId}>{children}</TitleId.Provider>
                            </div>
                        </motion.div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>,
        home.current ?? document.body
    );
};

export interface ModalHeaderProps {
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
    icon?: React.ReactNode;
    onClose?: () => void;
    className?: string;
    style?: React.CSSProperties;
    children?: React.ReactNode;
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({
    title,
    subtitle,
    icon,
    onClose,
    className = '',
    style,
    children,
}) => {
    const intl = useIntl();
    const titleId = useContext(TitleId);
    return (
        <div className={`${styles.header} ${className}`.trim()} style={style} data-testid="modal-header">
            {children ? (
                children
            ) : (
                <>
                    <div className={styles.headerLeft}>
                        {icon && <div className={styles.headerIcon}>{icon}</div>}
                        <div className={styles.headerTitles}>
                            {title && (
                                <h3 id={titleId} className={styles.title} data-testid="modal-title">
                                    {title}
                                </h3>
                            )}
                            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
                        </div>
                    </div>
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className={styles.closeButton}
                            aria-label={intl.formatMessage({ id: 'common.closeModal', defaultMessage: 'Close modal' })}
                            data-testid="modal-close-button"
                        >
                            <X size={24} aria-hidden="true" />
                        </button>
                    )}
                </>
            )}
        </div>
    );
};

export interface ModalBodyProps {
    children: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
}

export const ModalBody: React.FC<ModalBodyProps> = ({ children, className = '', style }) => {
    return (
        <div className={`${styles.body} ${className}`.trim()} style={style}>
            {children}
        </div>
    );
};

export interface ModalFooterProps {
    children: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
}

export const ModalFooter: React.FC<ModalFooterProps> = ({ children, className = '', style }) => {
    return (
        <div className={`${styles.footer} ${className}`.trim()} style={style}>
            {children}
        </div>
    );
};

Modal.Header = ModalHeader;
Modal.Body = ModalBody;
Modal.Footer = ModalFooter;

export interface ConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: React.ReactNode;
    message: React.ReactNode;
    confirmText?: string;
    cancelText?: string;
    variant?: 'primary' | 'danger';
    icon?: React.ReactNode;
    isLoading?: boolean;
    hideConfirm?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmText,
    cancelText,
    variant = 'primary',
    icon,
    isLoading = false,
    hideConfirm = false,
}) => {
    const intl = useIntl();
    return (
        <Modal isOpen={isOpen} onClose={onClose} size="sm" tone={variant === 'danger' ? 'danger' : 'word'} ariaLabel={typeof title === 'string' ? title : undefined}>
            <Modal.Header title={title} icon={icon} onClose={onClose} />
            <Modal.Body>
                <div className={styles.confirmMessage}>{message}</div>
            </Modal.Body>
            <Modal.Footer>
                <button
                    type="button"
                    onClick={onClose}
                    autoFocus={variant === 'danger'}
                    className={styles.cancel}
                    disabled={isLoading}
                >
                    {cancelText ?? intl.formatMessage({ id: 'common.cancel', defaultMessage: 'Cancel' })}
                </button>
                {!hideConfirm && <button
                    type="button"
                    onClick={onConfirm}
                    className={styles.confirm}
                    disabled={isLoading}
                >
                    {isLoading ? '...' : confirmText ?? intl.formatMessage({ id: 'common.confirm', defaultMessage: 'Confirm' })}
                </button>}
            </Modal.Footer>
        </Modal>
    );
};
