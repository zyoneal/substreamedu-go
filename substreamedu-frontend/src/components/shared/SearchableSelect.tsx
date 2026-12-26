import React, { useState, useRef, useEffect, useId, useMemo } from 'react';
import { useIntl } from 'react-intl';
import { Check, ChevronDown } from 'lucide-react';
import styles from './SearchableSelect.module.css';

interface SearchableSelectProps {
    options: { name: string }[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    noOptionsMessage?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
    options,
    value,
    onChange,
    placeholder: placeholderText,
    noOptionsMessage: noOptionsText
}) => {
    const intl = useIntl();
    const placeholder = placeholderText ?? intl.formatMessage({ id: 'select.search', defaultMessage: 'Search...' });
    const noOptionsMessage = noOptionsText ?? intl.formatMessage({ id: 'select.empty', defaultMessage: 'No options found' });
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const [dropdownPosition, setDropdownPosition] = useState<'bottom' | 'top'>('bottom');
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const listId = useId();

    const filteredOptions = useMemo(() => {
        if (!searchQuery.trim()) return options;
        
        const query = searchQuery.toLowerCase();
        return options.filter(option => 
            option.name.toLowerCase().includes(query)
        ).sort((a, b) => {
            const aIndex = a.name.toLowerCase().indexOf(query);
            const bIndex = b.name.toLowerCase().indexOf(query);
            if (aIndex !== bIndex) return aIndex - bIndex;
            return a.name.localeCompare(b.name);
        });
    }, [options, searchQuery]);

    useEffect(() => {
        setHighlightedIndex(0);
    }, [searchQuery]);

    useEffect(() => {
        if (isOpen && dropdownRef.current) {
            const highlightedElement = dropdownRef.current.querySelectorAll<HTMLElement>('[role="option"]')[highlightedIndex];
            if (highlightedElement) {
                highlightedElement.scrollIntoView?.({ block: 'nearest' });
            }
        }
    }, [highlightedIndex, isOpen]);

    useEffect(() => {
        if (isOpen && containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom;
            const spaceAbove = rect.top;
            const dropdownHeight = 400;

            if (spaceBelow < dropdownHeight && spaceAbove > spaceBelow) {
                setDropdownPosition('top');
            } else {
                setDropdownPosition('bottom');
            }
        }
    }, [isOpen]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                setSearchQuery('');
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (!isOpen && (e.key === 'Enter' || e.key === 'ArrowDown')) {
            e.preventDefault();
            setIsOpen(true);
            return;
        }

        if (!isOpen) return;

        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setHighlightedIndex(prev => 
                    prev < filteredOptions.length - 1 ? prev + 1 : prev
                );
                break;
            case 'ArrowUp':
                e.preventDefault();
                setHighlightedIndex(prev => prev > 0 ? prev - 1 : 0);
                break;
            case 'Enter':
                e.preventDefault();
                if (filteredOptions[highlightedIndex]) {
                    handleSelect(filteredOptions[highlightedIndex].name);
                }
                break;
            case 'Tab':
                setIsOpen(false);
                setSearchQuery('');
                break;
            case 'Escape':
                e.preventDefault();
                setIsOpen(false);
                setSearchQuery('');
                inputRef.current?.blur();
                break;
        }
    };

    const handleSelect = (optionName: string) => {
        onChange(optionName);
        setIsOpen(false);
        setSearchQuery('');
        inputRef.current?.blur();
    };

    const highlightMatch = (text: string, query: string) => {
        if (!query.trim()) return text;
        
        // The query is text, not a pattern: an open bracket used to break the page.
        const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
        return (
            <>
                {parts.map((part, index) => 
                    part.toLowerCase() === query.toLowerCase() ? (
                        <span key={index} className={styles.highlight}>{part}</span>
                    ) : (
                        <span key={index}>{part}</span>
                    )
                )}
            </>
        );
    };

    const selectedOption = options.find(opt => opt.name === value);

    return (
        <div className={styles.container} ref={containerRef}>
            <div 
                className={`${styles.inputWrapper} ${isOpen ? styles.open : ''}`}
                onMouseDown={(e) => {
                    if (e.target !== inputRef.current) {
                        e.preventDefault();
                        setIsOpen(true);
                        inputRef.current?.focus();
                    }
                }}
            >
                <input
                    ref={inputRef}
                    type="text"
                    role="combobox"
                    aria-expanded={isOpen}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={isOpen && filteredOptions[highlightedIndex] ? `${listId}-${highlightedIndex}` : undefined}
                    autoComplete="off"
                    className={styles.input}
                    aria-label={placeholder}
                    placeholder={selectedOption ? selectedOption.name : placeholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => setIsOpen(true)}
                    onKeyDown={handleKeyDown}
                />
                <ChevronDown size={20} className={`${styles.arrow} ${isOpen ? styles.arrowOpen : ''}`} aria-hidden="true" />
            </div>

            {isOpen && (
                <div 
                    className={`${styles.dropdown} ${dropdownPosition === 'top' ? styles.dropdownTop : styles.dropdownBottom}`} 
                    ref={dropdownRef}
                    id={listId}
                    role="listbox"
                    aria-label={placeholder}
                >
                    {filteredOptions.length > 0 ? (
                        <>
                            <div className={styles.resultsCount}>
                                {intl.formatMessage({ id: 'select.resultCount', defaultMessage: '{count, plural, one {# result} other {# results}}' }, { count: filteredOptions.length })}
                            </div>
                            {filteredOptions.map((option, index) => (
                                <button
                                    type="button"
                                    role="option"
                                    id={`${listId}-${index}`}
                                    tabIndex={-1}
                                    aria-selected={option.name === value}
                                    key={option.name}
                                    style={{ width: '100%', textAlign: 'left', border: 'none', background: 'transparent' }}
                                    className={`${styles.option} ${
                                        index === highlightedIndex ? styles.highlighted : ''
                                    } ${option.name === value ? styles.selected : ''}`}
                                    onClick={() => handleSelect(option.name)}
                                    onMouseEnter={() => setHighlightedIndex(index)}
                                >
                                    <span className={styles.optionName}>{highlightMatch(option.name, searchQuery)}</span>
                                    {option.name === value && <Check size={16} aria-hidden="true" />}
                                </button>
                            ))}
                        </>
                    ) : (
                        <div className={styles.noOptions}>{noOptionsMessage}</div>
                    )}
                </div>
            )}
        </div>
    );
};
