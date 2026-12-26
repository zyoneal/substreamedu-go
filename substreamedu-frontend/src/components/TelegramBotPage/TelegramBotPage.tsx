import React, { useCallback, useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { Check, Copy, Send } from 'lucide-react';
import { UserDto } from '../../interfaces/response/UserDto';
import { userService } from '../../services/UserService';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { TurningSolid } from '../shared/TurningSolid';
import base from '../GroupsPage/GroupsPage.module.css';
import { digitsOf, reminderCommand, Topic, TOPICS, zoneOf } from './reminder.logic';
import styles from './css/TelegramBotPage.module.css';

const ZONE = zoneOf(Intl.DateTimeFormat().resolvedOptions().timeZone);

/** The time of the reminder is a clock of solid cubes: a digit that changes rolls to the new one (Spec 208, DESIGN.md §12). */
const TelegramBotPage: React.FC = () => {
    usePixzenTheme();
    useRoomHeader('bot');
    const intl = useIntl();
    const [time, setTime] = useState('18:30');
    const [topic, setTopic] = useState<Topic>('all');
    const [copied, setCopied] = useState('');
    const [copying, setCopying] = useState(false);
    const [user, setUser] = useState<UserDto | null>(null);
    const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('loading');

    const command = reminderCommand(time, ZONE, topic);
    const topics: Record<Topic, string> = {
        all: intl.formatMessage({ id: 'bot.all', defaultMessage: 'Cards and homework' }),
        cards: intl.formatMessage({ id: 'bot.cards', defaultMessage: 'Cards only' }),
        homework: intl.formatMessage({ id: 'bot.homework', defaultMessage: 'Homework only' }),
    };

    const load = useCallback(async () => {
        setStatus('loading');
        try {
            const { data } = await userService.getCabinetInfo();
            setUser(data);
            setStatus(data ? 'ready' : 'failed');
        } catch (err) {
            console.error('Error fetching user data:', err);
            setStatus('failed');
        }
    }, []);
    useEffect(() => { load(); }, [load]);

    const copy = async () => {
        setCopying(true);
        try {
            await navigator.clipboard.writeText(command);
            setCopied(command);
        } catch {
            setCopied('manual');
        } finally {
            setCopying(false);
        }
    };
    const isCopied = Boolean(command) && copied === command;

    const [h1, h2, m1, m2] = digitsOf(time).map((digit, place) => (
        <TurningSolid key={place} className={styles.digit} face={{ key: digit, tone: 'word', content: <span>{digit}</span> }} />
    ));

    return (
        <section className={`${base.page} ${styles.page}`} aria-labelledby="bot-title">
            <div className={`${base.panel} ${styles.panel}`}>
                <h1 id="bot-title">{intl.formatMessage({ id: 'bot.title', defaultMessage: 'Study with Telegram' })}</h1>
                {status === 'loading' ? (
                    <p role="status" className={base.wait}>{intl.formatMessage({ id: 'common.loading', defaultMessage: 'Loading…' })}</p>
                ) : status === 'failed' || !user ? (
                    <div className={base.message} role="alert">
                        <p>{intl.formatMessage({ id: 'known.profile.loadFailed', defaultMessage: 'Unable to load your account details. Please try again.' })}</p>
                        <button type="button" className={base.boxButton} onClick={load}>{intl.formatMessage({ id: 'common.tryAgain', defaultMessage: 'Try again' })}</button>
                    </div>
                ) : <>
                    <p className={styles.intro}>{intl.formatMessage({ id: 'bot.intro', defaultMessage: 'Connect the bot to review your cards. Daily reminders are optional.' })}</p>
                    <a href={`https://t.me/substreamedu_bot?start=${encodeURIComponent(user.telegramToken || '')}`}
                        target="_blank" rel="noopener noreferrer" className={base.boxButton}>
                        <Send size={24} aria-hidden="true" />
                        {intl.formatMessage({ id: 'bot.connect', defaultMessage: 'Connect to Telegram Bot' })}
                    </a>

                    <h2>{intl.formatMessage({ id: 'bot.schedule', defaultMessage: 'Daily reminders' })}</h2>
                    <div className={styles.fields}>
                        <div>
                            <label htmlFor="bot-time">{intl.formatMessage({ id: 'bot.time', defaultMessage: 'Time' })}</label>
                            <div className={base.field}>
                                <input id="bot-time" type="time" value={time} onChange={event => { setTime(event.target.value); setCopied(''); }} />
                            </div>
                        </div>
                        <div>
                            <label htmlFor="bot-topic">{intl.formatMessage({ id: 'bot.topic', defaultMessage: 'Remind me about' })}</label>
                            <div className={base.field}>
                                <select id="bot-topic" value={topic} onChange={event => { setTopic(event.target.value as Topic); setCopied(''); }}>
                                    {TOPICS.map(key => <option key={key} value={key}>{topics[key]}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>
                    <div className={`${base.field} ${styles.command}`} role="group" aria-label={intl.formatMessage({ id: 'bot.command', defaultMessage: 'Command for the bot' })}>
                        <code>{command}</code>
                        <button type="button" className={base.submit} disabled={!command || copying} onClick={copy}
                            aria-label={intl.formatMessage({ id: 'bot.copy', defaultMessage: 'Copy command' })}>
                            {isCopied ? <Check size={26} aria-hidden="true" /> : <Copy size={24} aria-hidden="true" />}
                        </button>
                    </div>
                    <p role="status" className={styles.done}>{isCopied && intl.formatMessage({ id: 'bot.copied', defaultMessage: 'Copied' })}</p>
                    {copied === 'manual' && <p role="alert" className={base.alert}>{intl.formatMessage({ id: 'bot.manual', defaultMessage: 'Select and copy the command manually.' })}</p>}
                    <p className={styles.note}>{intl.formatMessage({ id: 'bot.activate', defaultMessage: 'Send this command to the bot in your private chat to turn reminders on. You can snooze a reminder for an hour.' })}</p>
                    <p className={styles.note}>{intl.formatMessage({ id: 'bot.stop', defaultMessage: 'To stop, send' })} <code>/reminders off</code></p>
                </>}
            </div>
            <div className={`${base.view} ${styles.view}`} aria-hidden="true">
                <div className={styles.clock}>
                    {h1}{h2}<span className={styles.colon} />{m1}{m2}
                </div>
                <TurningSolid className={styles.topic} face={{ key: topic, tone: 'translation', content: <span>{topics[topic]}</span> }} />
            </div>
        </section>
    );
};

export default TelegramBotPage;
