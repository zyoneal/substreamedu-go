import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage, useIntl } from 'react-intl';
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Layers, Rotate3D, Search, Volume2, X } from 'lucide-react';
import { useTTS } from '../../../hooks/useTTS';
import { useRoomHeader } from '../../LearningPage/room/useRoomHeader';
import { exampleWords } from '../city/example';
import { CityWord, countLevels, findWords, WordLevel } from '../city/plan';
import { useCity } from '../city/useCity';
import { SEARCH_DEBOUNCE_MS } from '../utils/dictionaryUtils';
import styles from './CityScene.module.css';
import common from '../DictionaryPage.module.css';

const SHOWN_RESULTS = 4;

interface Props {
  /** null while loading. */
  words: readonly CityWord[] | null;
  failed: boolean;
  retry: () => void;
  /** Opens the list of words below, filtered by the text. */
  onShowInList: (query: string, level?: WordLevel) => void;
  actions: React.ReactNode;
}

/** First screen: the whole dictionary as a city. English is on one side of every building, its translation on the other (Spec 199). */
export function CityScene({ words, failed, retry, onShowInList, actions }: Props) {
  const intl = useIntl();
  const { locale } = intl;
  useRoomHeader('city');
  const { play, playingItemId } = useTTS();
  const search = React.useRef<HTMLInputElement>(null);
  const trigger = React.useRef<HTMLButtonElement | null>(null);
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

  const leave = () => {
    setTyped('');
    setQuery('');
    setPicked(null);
    const target = trigger.current?.isConnected ? trigger.current : search.current;
    target?.focus({ preventScroll: true });
    trigger.current = null;
  };
  const loading = words === null && !failed;
  const preview = empty ? city?.filter(item => item.word) : undefined;
  const flatSearch = drawing === false && found.length > 0;
  const legend = [
    ['mastered', counts.mastered, intl.formatMessage({ id: 'dashboard.stats.mastered', defaultMessage: 'Mastered' })],
    ['learning', counts.learning, intl.formatMessage({ id: 'dashboard.stats.learning', defaultMessage: 'in progress' })],
    ['new', counts.new, intl.formatMessage({ id: 'dashboard.stats.new', defaultMessage: 'New' })],
  ] as const;

  return (
    <section className={styles.scene} aria-labelledby="dictionary-title" aria-busy={loading}
      data-unavailable={failed} data-searching={Boolean(query)}
      onKeyDown={event => { if (event.key === 'Escape' && (typed || selected)) leave(); }}>
      <canvas ref={canvas} className={styles.canvas} data-ready={drawing === true && !failed} aria-hidden="true" />
      <div className={styles.first}>
        <div className={styles.panel}>
          <h1 id="dictionary-title">
            {intl.formatMessage({ id: 'dictionaryTitle', defaultMessage: 'My <do>dictionary</do>' }).replace(/<\/?do>/g, '')}
          </h1>
          {!empty && !failed && <p className={styles.total} aria-live="polite">
            {words && <><b>{intl.formatNumber(words.length)}</b>{' '}
              <FormattedMessage id="dashboard.stats.totalWords" defaultMessage="total words" values={{ count: words.length }} /></>}
          </p>}

          {failed ? (
            <div role="alert" className={styles.sceneNote}>
              <p><FormattedMessage id="city.failed" defaultMessage="Could not load your words" /></p>
              <button type="button" className={common.lineButton} onClick={retry}><FormattedMessage id="plan.retry" defaultMessage="Retry" /></button>
            </div>
          ) : loading ? (
            <p className={styles.sceneNote} role="status"><FormattedMessage id="common.loading" defaultMessage="Loading…" /></p>
          ) : empty ? (
            <div className={styles.sceneNote}>
              <p><FormattedMessage id="city.example" defaultMessage="This is an example. Save your first word, and it becomes the first building of your own city." /></p>
              <div className={styles.quick}>
                <Link to="/videos" className={common.boxButton}>
                  <FormattedMessage id="dictionary.exploreVideos" defaultMessage="Explore Videos" /><ArrowRight size={22} aria-hidden="true" />
                </Link>
                <Link to="/books" className={common.lineButton}>
                  <BookOpen size={20} aria-hidden="true" /><FormattedMessage id="nav.Books" defaultMessage="Books" />
                </Link>
              </div>
              {drawing !== false && <div className={styles.examples}>
                {preview?.map(item => (
                  <button key={item.id} type="button" aria-pressed={picked === item.id} lang="en"
                    onClick={event => { trigger.current = event.currentTarget; pick(picked === item.id ? null : item.id); }}>
                    {item.word.slice(0, 1) + item.word.slice(1).toLowerCase()}<ArrowUpRight size={18} aria-hidden="true" />
                  </button>
                ))}
              </div>}
            </div>
          ) : (
            <>
              <form className={styles.find} role="search" onSubmit={event => { event.preventDefault(); setQuery(typed.trim()); }}>
                <Search size={24} aria-hidden="true" />
                <input ref={search} type="text" value={typed} onChange={event => { trigger.current = null; setTyped(event.target.value); }} autoComplete="off" spellCheck={false}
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
                  {found.length > 2 && (
                    <button type="button" className={common.textButton} onClick={() => onShowInList(query)}>
                      <FormattedMessage id="city.all" defaultMessage="All matches: {count}" values={{ count: found.length }} />
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className={styles.distribution} aria-hidden="true">
                    {legend.map(([level, count]) => count > 0 && (
                      <span key={level} data-level={level} style={{ flexGrow: count }} />
                    ))}
                  </div>
                  <ul className={styles.legend}>
                    {words && legend.map(([level, count, name]) => (
                      <li key={level} data-level={level}>
                        <button type="button" disabled={!count} onClick={() => onShowInList('', level)}>
                          <b>{intl.formatNumber(count)}</b> <span>{name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className={styles.about}>
                    <FormattedMessage id="city.about" defaultMessage="Every building is a word. The better you know it, the taller it stands." />
                  </p>
                </>
              )}
              {!query && <div className={styles.quick}>
                <button className={common.boxButton} type="button" onClick={() => onShowInList('')}>
                  <FormattedMessage id="allWords" defaultMessage="All words" /><ArrowDown size={20} aria-hidden="true" />
                </button>
                <Link className={common.lineButton} to="/learning">
                  <Layers size={20} aria-hidden="true" /><FormattedMessage id="nav.Practice" defaultMessage="Practice" />
                </Link>
              </div>}
            </>
          )}
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>

        <div className={styles.view} data-flat={drawing === false} data-result={flatSearch}>
          <div ref={place} className={styles.place}>
            {drawing === false && !failed && !flatSearch && (
              <div className={styles.index}>
                {(preview ?? city?.slice(0, 6))?.map(item => (
                  <button key={item.id} type="button" aria-pressed={picked === item.id} onClick={event => { trigger.current = event.currentTarget; pick(item.id); }}>
                    <span>{side && item.meaning ? item.meaning : item.word}</span><ArrowRight size={20} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className={styles.caption} data-open={Boolean(selected)}>
            {selected ? <>
              <div className={styles.captionText} aria-live="polite">
                <p className={styles.phrase} lang="en">{selected.word}</p>
                <p className={styles.meaning}>{selected.meaning}</p>
              </div>
              <div className={styles.captionButtons}>
                <button type="button" className={common.iconButton} data-playing={playingItemId === selected.id}
                  onClick={() => play(selected.word, selected.id)}
                  aria-label={intl.formatMessage({ id: 'city.listen', defaultMessage: 'Listen' })}><Volume2 size={22} aria-hidden="true" /></button>
                {!empty && (
                  <button type="button" className={common.lineButton} onClick={() => onShowInList(selected.word)}>
                    <FormattedMessage id="city.showInList" defaultMessage="Show in the list" />
                  </button>
                )}
                <button type="button" className={common.iconButton} onClick={leave}
                  aria-label={intl.formatMessage({ id: 'city.back', defaultMessage: 'Back to the whole city' })}><X size={22} aria-hidden="true" /></button>
              </div>
            </> : drawing !== null && !failed && (
              <button type="button" className={common.lineButton} onClick={() => setSide(side ? 0 : 1)}>
                <Rotate3D size={20} aria-hidden="true" />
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
