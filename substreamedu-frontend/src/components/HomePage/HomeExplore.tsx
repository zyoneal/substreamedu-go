import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BookOpen, Captions, Clapperboard, FileText, Music, Video } from 'lucide-react';
import { FormattedMessage, useIntl } from 'react-intl';
import { usePromoPlayback } from './usePromoPlayback';
import { UiLanguageSelect } from '../LanguageSelector/UiLanguageSelect';
import styles from './HomeExplore.module.css';

const formats = [
  ['Videos', '/videos', Video, 'YouTube'],
  ['Movies', '/videos?tab=upload', Clapperboard, 'MP4'],
  ['Books', '/books', BookOpen, 'EPUB · TXT'],
  ['Songs', '/songs-demo', Music, ''],
  ['Texts', '/texts-demo', FileText, 'TXT'],
  ['Subtitles', '/subtitles-demo', Captions, 'SRT · VTT'],
] as const;

export function HomeExplore() {
  const intl = useIntl();
  const teacher = usePromoPlayback();
  const [failed, setFailed] = React.useState(false);
  const lang = ['ru', 'uk'].includes(intl.locale) ? intl.locale : 'en';
  const title = intl.formatMessage({ id: 'homePage.promo.ch4.title', defaultMessage: 'Teacher workspace' });
  return (
    <div className={styles.wrap}>
      <section id="materials" className={styles.row}>
        <div>
          <h2><FormattedMessage id="nav.Materials" defaultMessage="Materials" /></h2>
          <p><FormattedMessage id="homePage.materials.summary" defaultMessage="Open any format without an account." /></p>
        </div>
        <div className={styles.formats}>
          {formats.map(([name, path, Icon, format]) => (
            <Link key={path} to={path} aria-label={intl.formatMessage({ id: 'nav.' + name, defaultMessage: name })}>
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              <FormattedMessage id={'nav.' + name} defaultMessage={name} />
              <small>{format}</small>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
      <section className={styles.row}>
        <h2><FormattedMessage id="nav.Dictionary" defaultMessage="Dictionary" /></h2>
        <div>
          <p><FormattedMessage id="homePage.dictionary.summary" defaultMessage="Save a phrase with its original sentence. FSRS schedules each review based on what you remember." /></p>
          <Link to="/review-demo"><FormattedMessage id="homePage.dictionary.practice" defaultMessage="Try a short review" /><ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </section>
      <section className={styles.row}>
        <div>
          <h2>{title}</h2>
          <p><FormattedMessage id="homePage.promo.ch4.desc" defaultMessage="Run student groups, annotate on a live board, and generate lessons from scenes." /></p>
          <Link to="/teacher"><FormattedMessage id="homePage.teacher.open" defaultMessage="Open teacher workspace" /><ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <video ref={teacher} hidden={failed} onError={() => setFailed(true)} muted playsInline loop controls preload="none" width={720} height={864}
          aria-label={title} poster={`/promo-teacher-${lang}.jpg`} src={`/promo-teacher-${lang}.mp4`} />
      </section>
    </div>
  );
}

export function HomeFooter() {
  return (
    <div className={styles.footerWrap}>
      <footer className={styles.footer}>
        <strong>SubStreamEdu</strong>
        <a href="#materials"><FormattedMessage id="nav.Materials" defaultMessage="Materials" /></a>
        <a href="#faq">FAQ</a>
        <a href="https://t.me/substreamEdu" rel="noopener noreferrer" target="_blank">Telegram<ArrowUpRight size={14} aria-hidden="true" /></a>
        <UiLanguageSelect />
      </footer>
    </div>
  );
}
