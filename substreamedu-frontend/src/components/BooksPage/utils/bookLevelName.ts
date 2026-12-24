import type { IntlShape } from 'react-intl';

const LEVEL_NAMES: Record<string, { id: string; defaultMessage: string }> = {
    A1: { id: 'books.levelA1', defaultMessage: 'Elementary' },
    A2: { id: 'books.levelA2', defaultMessage: 'Pre-Intermediate' },
    B1: { id: 'books.levelB1', defaultMessage: 'Intermediate' },
    B2: { id: 'books.levelB2', defaultMessage: 'Upper-Intermediate' },
    C1: { id: 'books.levelC1', defaultMessage: 'Advanced' },
};

export const bookLevelName = (intl: IntlShape, level: string): string => (
    LEVEL_NAMES[level] ? intl.formatMessage(LEVEL_NAMES[level]) : level
);
