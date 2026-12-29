import React from 'react';
import { decodeHtmlEntities } from '../utils/storyHighlightUtils';
import styles from './Room.module.css';

export function PhraseExample({ context, word, onWordClick, lang }: {
  context?: string;
  word: string;
  onWordClick?: () => void;
  lang?: string;
}) {
  const decoded = decodeHtmlEntities(context || '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/^["“«]+|["”»]+$/g, '')
    .trim();
  if (!decoded || !word) return null;

  const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (
    <p className={styles.context} lang={lang}>
      &ldquo;
      {decoded.split(new RegExp(`(${escapedWord})`, 'gi')).map((part, idx) => {
        if (idx % 2 === 0) return part;
        if (!onWordClick) return <strong key={idx}>{part}</strong>;
        // An inline target keeps the quotes and the phrase in the same line flow.
        return (
          <span key={idx} role="button" tabIndex={0} className={styles.contextWord} onClick={onWordClick}
            onKeyDown={event => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onWordClick();
            }}>
            {part}
          </span>
        );
      })}
      &rdquo;
    </p>
  );
}
