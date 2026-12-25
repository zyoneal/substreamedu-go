import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowRight, Search, Volume2, X } from 'lucide-react';
import { useTTS } from '../../../hooks/useTTS';
import { useRoomHeader } from '../../LearningPage/room/useRoomHeader';
import { exampleWords } from '../city/example';
import { CityWord, countLevels, findWords } from '../city/plan';
import { useCity } from '../city/useCity';
import { SEARCH_DEBOUNCE_MS } from '../utils/dictionaryUtils';
import styles from '../DictionaryPage.module.css';

const SHOWN_RESULTS = 4;

interface Props {
  /** null while loading. */
  words: readonly CityWord[] | null;
  failed: boolean;
  retry: () => void;
  /** Opens the list of words below, filtered by the text. */
  onShowInList: (query: string) => void;
  actions: React.ReactNode;
}

/** First screen: the whole dictionary as a city. English is on one side of every building, its translation on the other (Spec 199). */
export function CityScene({ words, failed, retry, onShowInList, actions }: Props) {
  const intl = useIntl();
  const { locale } = intl;
  useRoomHeader('city');
  const { play, playingItemId } = useTTS();
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [side, setSide] = useState<0 | 1>(0);

  const empty = words?.length === 0;
  const city = useMemo(() => (empty ? exampleWords(locale) : words), [empty, words, locale]);
  const found = useMemo(() => findWords(words || [], query), [words, query]);
  const marked = useMemo(() => (query && found.length ? new Set(found.map(({ id }) => id)) : null), [query, found]);
  const counts = useMemo(() => countLevels(words || []), [words]);
  const selected = useMemo(() => (picked === null ? undefined : city?.find(({ id }) => id === picked)), [city, picked]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(typed.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);
  // The best answer is shown at once: no need to press anything after typing.
  useEffect(() => { setPicked(query && found.length ? found[0].id : null); }, [query, found]);

  const pick = useCallback((id: number | null) => {
    setPicked(id === null || city?.find(word => word.id === id)?.word ? id : null);
  }, [city]);
  const { canvas, place, drawing } = useCity({ words: city, language: locale, selected: picked, marked, side, onPick: pick });

  const leave = () => { setTyped(''); setQuery(''); setPicked(null); };
  const legend = [
    ['mastered', counts.mastered, intl.formatMessage({ id: 'dashboard.stats.mastered', defaultMessage: 'Mastered' })],
    ['learning', counts.learning, intl.formatMessage({ id: 'dashboard.stats.learning', defaultMessage: 'in progress' })],
    ['new', counts.new, intl.formatMessage({ id: 'dashboard.stats.new', defaultMessage: 'New' })],
  ] as const;

  return (
    <section className={styles.scene} aria-labelledby="dictionary-title">
      <canvas ref={canvas} className={styles.canvas} data-ready={drawing === true} aria-hidden="true" />
      <div className={styles.first}>
        <div className={styles.panel}>
          <h1 id="dictionary-title">
            {intl.formatMessage({ id: 'dictionaryTitle', defaultMessage: 'My <do>dictionary</do>' }).replace(/<\/?do>/g, '')}
          </h1>
          <p className={styles.total} aria-live="polite">
            {words && <><b>{intl.formatNumber(words.length)}</b>{' '}
              <FormattedMessage id="dashboard.stats.totalWords" defaultMessage="total words" values={{ count: words.length }} /></>}
          </p>

          {failed ? (
            <div role="alert" className={styles.sceneNote}>
              <p><FormattedMessage id="city.failed" defaultMessage="Could not load your words" /></p>
              <button type="button" className={styles.lineButton} onClick={retry}><FormattedMessage id="plan.retry" defaultMessage="Retry" /></button>
            </div>
          ) : empty ? (
            <div className={styles.sceneNote}>
              <p><FormattedMessage id="city.example" defaultMessage="This is an example. Save your first word, and it becomes the first building of your own city." /></p>
              <Link to="/videos" className={styles.boxButton}>
                <FormattedMessage id="dictionary.exploreVideos" defaultMessage="Explore Videos" /><ArrowRight size={22} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <>
              <form className={styles.find} role="search" onSubmit={event => { event.preventDefault(); setQuery(typed.trim()); }}>
                <Search size={24} aria-hidden="true" />
                <input type="text" value={typed} onChange={event => setTyped(event.target.value)} autoComplete="off" spellCheck={false}
                  placeholder={intl.formatMessage({ id: 'city.find', defaultMessage: 'Find a word' })}
                  aria-label={intl.formatMessage({ id: 'city.find', defaultMessage: 'Find a word' })} />
                {typed && (
                  <button type="button" onClick={leave} aria-label={intl.formatMessage({ id: 'dictionary.clearSearch', defaultMessage: 'Clear Search' })}>
                    <X size={22} aria-hidden="true" />
                  </button>
                )}
              </form>
              {query ? (
                <div className={styles.found} aria-live="polite">
                  {!found.length && <p>{words && <FormattedMessage id="dictionary.noWordsFor" defaultMessage={'No words found for "{query}"'} values={{ query }} />}</p>}
                  <ul>
                    {found.slice(0, SHOWN_RESULTS).map(word => (
                      <li key={word.id}>
                        <button type="button" onClick={() => setPicked(word.id)} aria-pressed={word.id === picked} data-level={word.level}>
                          <b lang="en">{word.word}</b> <span>{word.meaning}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {found.length > SHOWN_RESULTS && (
                    <button type="button" className={styles.textButton} onClick={() => onShowInList(query)}>
                      <FormattedMessage id="city.all" defaultMessage="All matches: {count}" values={{ count: found.length }} />
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <ul className={styles.legend}>
                    {words && legend.map(([level, count, name]) => (
                      <li key={level} data-level={level}><b>{intl.formatNumber(count)}</b> <span>{name}</span></li>
                    ))}
                  </ul>
                  <p className={styles.about}>
                    <FormattedMessage id="city.about" defaultMessage="Every building is a word. The better you know it, the taller it stands." />
                  </p>
                </>
              )}
            </>
          )}
          <div className={styles.actions}>{actions}</div>
        </div>

        <div className={styles.view}>
          <div ref={place} className={styles.place} aria-hidden="true" />
          <div className={styles.caption} data-open={Boolean(selected)}>
            {selected ? <>
              <div className={styles.captionText} aria-live="polite">
                <p className={styles.phrase} lang="en">{selected.word}</p>
                <p className={styles.meaning}>{selected.meaning}</p>
              </div>
              <div className={styles.captionButtons}>
                <button type="button" className={styles.iconButton} data-playing={playingItemId === selected.id}
                  onClick={() => play(selected.word, selected.id)}
                  aria-label={intl.formatMessage({ id: 'city.listen', defaultMessage: 'Listen' })}><Volume2 size={22} aria-hidden="true" /></button>
                {!empty && (
                  <button type="button" className={styles.lineButton} onClick={() => onShowInList(selected.word)}>
                    <FormattedMessage id="city.showInList" defaultMessage="Show in the list" />
                  </button>
                )}
                <button type="button" className={styles.iconButton} onClick={leave}
                  aria-label={intl.formatMessage({ id: 'city.back', defaultMessage: 'Back to the whole city' })}><X size={22} aria-hidden="true" /></button>
              </div>
            </> : drawing && (
              <button type="button" className={styles.lineButton} onClick={() => setSide(side ? 0 : 1)}>
                {side ? <FormattedMessage id="city.showEnglish" defaultMessage="Turn to English" />
                  : <FormattedMessage id="city.showMeanings" defaultMessage="Turn to the translations" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
