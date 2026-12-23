import React, { useContext, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IntlContext } from 'react-intl';
import { BookOpen, BookmarkCheck, BookmarkPlus, Clock, Volume2 } from 'lucide-react';
import { LanguageContext } from '../LanguageContext';
import { AuthContext } from '../../store/AuthContext';
import { AuthService } from '../../services/AuthService';
import { DictionaryService } from '../../services/DictionaryService';
import { SubtitleService } from '../../services/SubtitleService';
import { savePersonalWord } from '../../services/PersonalWordService';
import type { LessonResponse, LessonVocabularyItem } from '../../services/LessonService';
import { formatTimestampSec } from '../../utils/videoTimestampUtils';
import { isUsageLimitsEnabled } from '../../constants/featureFlags';
import { useStudioCopy } from '../../locales/lessonStudio';
import { Button } from '../ui';
import styles from './StudentLessonPage.module.css';

const key = (text: string) => text.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
type Index = Map<string, string>;

async function dictionaryIndex() {
  const words = await DictionaryService.fetchDictionaryItemsLight();
  const index: Index = new Map();
  for (const entry of words) {
    if (!entry.highlightedText || entry.cardType === 1) continue;
    const word = key(entry.highlightedText);
    const translation = entry.translatedText?.trim().replace(/^\((.+)\)$/, '$1') || '';
    const value = key(translation) === key(entry.definition || '') ? '' : translation;
    if (!index.has(word) || value) index.set(word, value);
  }
  return index;
}

// Older dictionary rows have no language code. Avoid obvious script mismatches.
function canReuse(text: string, target: string) {
  if (target === 'uk' || target === 'ru') {
    return /\p{Script=Cyrillic}/u.test(text) && !(target === 'uk' ? /[ыэъё]/i : /[іїєґ]/i).test(text);
  }
  if (target === 'ar') return /\p{Script=Arabic}/u.test(text);
  return !target || !/[\p{Script=Cyrillic}\p{Script=Arabic}]/u.test(text);
}

// Limit simultaneous contextual lookups even when several rows enter the viewport.
const waiting: Array<() => void> = [];
let slots = 3;
async function translateVisible(
  signal: AbortSignal,
  request: Parameters<typeof SubtitleService.getTranslationProd>[0],
) {
  if (slots > 0) slots--;
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    if (signal.aborted) throw new Error('Lesson closed');
    return await SubtitleService.getTranslationProd(request);
  } finally {
    const resume = waiting.shift();
    if (resume) resume();
    else slots++;
  }
}

interface Props {
  lesson: LessonResponse;
  groupName?: string;
  preview: boolean;
  seek: (time: number) => void;
  speak: (word: string) => void;
}

export function LessonVocabulary({ lesson, groupName, preview, seek, speak }: Props) {
  const t = useStudioCopy();
  const { isLoggedIn } = useContext(AuthContext);
  const { fluentLanguage } = useContext(LanguageContext);
  const locale = useContext(IntlContext)?.locale.split('-')[0];
  const target = fluentLanguage || (locale === 'uk' || locale === 'ru' ? locale : '');
  const user = isLoggedIn ? AuthService.getUserEmail() || 'member' : '';
  const dictionaryKey = ['lessonDictionary', user];
  const dictionary = useQuery({
    queryKey: dictionaryKey,
    queryFn: dictionaryIndex,
    enabled: !!user,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const resource = groupName
    ? 'Class: ' + groupName
    : 'Group: ' +
      (lesson.title || lesson.content.title || 'Lesson').replace(/[/?#]/g, ' ').trim().slice(0, 240);
  const blocked =
    !!user && (dictionary.isFetching || !dictionary.data || dictionary.isError);
  const client = useQueryClient();
  const [pending, setPending] = useState(new Set<string>());

  async function save(item: LessonVocabularyItem, translation: string) {
    const word = key(item.word);
    if (!user) return alert(t.loginWord);
    if (!translation || blocked || pending.has(word) || dictionary.data?.has(word)) return;
    setPending((current) => new Set(current).add(word));
    try {
      await savePersonalWord({
        resourceName: resource,
        highlightedText: item.word.trim(),
        context: item.context || item.word,
        definition: item.definition,
        translation,
        note: '',
        transcription: null,
        imageUrl: null,
        timestampSec: Math.floor(item.timestamp_sec),
        sourceUrl: lesson.youtube_id ? 'https://www.youtube.com/watch?v=' + lesson.youtube_id : undefined,
      });
      client.setQueryData<Index>(dictionaryKey, (current) => new Map(current).set(word, translation));
      void client.invalidateQueries({ queryKey: ['dictionaryItems'] });
      void client.invalidateQueries({ queryKey: ['dictionaryResources'] });
    } catch {
      alert(t.saveWordError);
    } finally {
      setPending((current) => {
        const next = new Set(current);
        next.delete(word);
        return next;
      });
    }
  }

  return (
    <section className={styles.sectionBlock}>
      <h2 className={styles.sectionTitle}>
        <BookOpen size={20} className={styles.sectionIcon} aria-hidden />
        {t.vocabulary}
      </h2>
      {!preview && <p className={styles.sectionSubtitle}>{t.wordDestination}</p>}
      {!target && <p role="status">{t.chooseTranslation}</p>}
      {dictionary.isError && (
        <Button variant="secondary" disabled={dictionary.isFetching} onClick={() => dictionary.refetch()}>
          {t.retryDictionary}
        </Button>
      )}
      <div className={styles.vocabGrid}>
        {lesson.content.vocabulary.map((item, i) => {
          const word = key(item.word);
          return (
            <WordCard
              key={JSON.stringify([user, target, item.word, item.context, i])}
              item={item}
              target={target}
              stored={user ? dictionary.data?.get(word) : undefined}
              resource={resource}
              blocked={blocked}
              pending={pending.has(word)}
              speak={speak}
              seek={lesson.youtube_id ? seek : undefined}
              save={preview ? undefined : save}
            />
          );
        })}
      </div>
    </section>
  );
}

interface CardProps {
  item: LessonVocabularyItem;
  target: string;
  stored?: string;
  resource: string;
  blocked: boolean;
  pending: boolean;
  speak: Props['speak'];
  seek?: Props['seek'];
  save?: (item: LessonVocabularyItem, translation: string) => void;
}

function WordCard({ item, target, stored, resource, blocked, pending, speak, seek, save }: CardProps) {
  const t = useStudioCopy();
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const existing = stored !== undefined;
  const known =
    stored && canReuse(stored, target) && key(stored) !== key(item.definition || '') ? stored : '';
  const lookup = useQuery({
    queryKey: ['lessonTranslation', target, item.word, item.context],
    enabled: !!target && !known && !blocked && visible && !isUsageLimitsEnabled(),
    refetchOnWindowFocus: false,
    retryOnMount: false,
    retry: false,
    staleTime: Infinity,
    queryFn: async ({ signal }) => {
      const result = await translateVisible(signal, {
        resourceName: resource,
        highlightedText: item.word,
        context: item.context || item.word,
        learningLanguage: 'en',
        fluentLanguage: target,
        disableLemmatization: true,
      });
      const text = result.translation
        ?.trim()
        .replace(/^\((.+)\)$/, '$1')
        .trim();
      if (
        !text ||
        text === 'Error parsing AI response.' ||
        text === 'undefined' ||
        key(text) === key(item.definition || '')
      )
        throw Error('Missing translation');
      return text;
    },
  });
  const translation = known || lookup.data;
  return (
    <article ref={ref} className={styles.vocabCard}>
      <div>
        <div className={styles.vocabTopRow}>
          <h3 className={styles.vocabWord}>{item.word}</h3>
          <button
            type="button"
            className={styles.soundBtn}
            onClick={() => speak(item.word)}
            aria-label={t.speakWord + ' ' + item.word}
          >
            <Volume2 size={18} />
          </button>
        </div>
        <p className={styles.vocabDefinition}>
          <span>{item.definition}</span>{' '}
          {translation ? (
            <bdi lang={target}>({translation})</bdi>
          ) : lookup.isFetching ? (
            t.translating
          ) : (
            target &&
            !blocked &&
            (lookup.isError || isUsageLimitsEnabled()) && (
              <Button size="sm" variant="link" onClick={() => lookup.refetch()}>
                {t.translateWord}
              </Button>
            )
          )}
        </p>
        {item.context && <p className={styles.vocabContextQuote}>&ldquo;{item.context}&rdquo;</p>}
      </div>
      <div className={styles.vocabFooter}>
        {seek && item.timestamp_sec > 0 ? (
          <button type="button" className={styles.timestampLink} onClick={() => seek(item.timestamp_sec)}>
            <Clock size={12} aria-hidden />
            {formatTimestampSec(item.timestamp_sec)}
          </button>
        ) : (
          <span className={styles.cefrMeta}>{item.cefr}</span>
        )}
        {save && (
          <button
            type="button"
            className={styles.saveWordBtn + ' ' + (existing ? styles.saveWordBtnSaved : '')}
            disabled={blocked || pending || existing || !translation}
            aria-busy={pending || blocked || lookup.isFetching}
            onClick={() => translation && save(item, translation)}
            title={existing ? t.alreadySaved : t.saveWordTitle}
          >
            {existing ? <BookmarkCheck size={14} /> : <BookmarkPlus size={14} />}
            <span>{existing ? t.saved : pending ? t.savingWord : t.saveWord}</span>
          </button>
        )}
      </div>
    </article>
  );
}
