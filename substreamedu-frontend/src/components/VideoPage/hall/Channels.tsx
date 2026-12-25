import React from 'react';
import { useIntl } from 'react-intl';
import styles from './VideoHall.module.css';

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
    <section className={styles.channels} aria-labelledby="channels-title">
      <h2 id="channels-title">{intl.formatMessage({ id: 'videoPage.recommendedChannels', defaultMessage: 'Recommended channels' })}</h2>
      <p>{intl.formatMessage({ id: 'hall.channelsHint', defaultMessage: 'Open a channel on YouTube, copy a link to any video and paste it above.' })}</p>
      <ul>
        {CHANNELS.map(([name, handle]) => (
          <li key={handle}><a href={`https://www.youtube.com/${handle}`} target="_blank" rel="noopener noreferrer">{name}</a></li>
        ))}
      </ul>
    </section>
  );
}
