import React from 'react';
import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { useIntl } from 'react-intl';
import styles from './Channels.module.css';

const CHANNELS = [
  ['Volka English', '@VolkaEnglish'],
  ['Mark Rober', '@MarkRober'],
  ['MrBeast', '@MrBeast'],
  ['Yes Theory', '@YesTheory'],
  ['Vogue', '@Vogue'],
  ['Dude Perfect', '@dudeperfect'],
  ['Nick DiGiovanni', '@NickDiGiovanni'],
  ['The Try Guys', '@tryguys'],
  ['Beast Reacts', '@BeastReacts'],
] as const;

export function Channels() {
  const intl = useIntl();
  return (
    <section id="channels" className={styles.channels} aria-labelledby="channels-title">
      <h2 id="channels-title">{intl.formatMessage({ id: 'videoPage.recommendedChannels', defaultMessage: 'Recommended channels' })}</h2>
      <p>{intl.formatMessage({ id: 'hall.channelsHint', defaultMessage: 'Open a channel on YouTube, copy a link to any video and paste it above.' })}</p>
      <ul>
        {CHANNELS.map(([name, handle]) => (
          <li key={handle}><a href={`https://www.youtube.com/${handle}`} target="_blank" rel="noopener noreferrer"><span lang="en">{name}</span><ArrowUpRight size={24} aria-hidden="true" /></a></li>
        ))}
      </ul>
      <a href="#youtube-url" className={styles.back}>
        <ArrowUp size={18} aria-hidden="true" />{intl.formatMessage({ id: 'hall.linkPlaceholder', defaultMessage: 'YouTube link' })}
      </a>
    </section>
  );
}
