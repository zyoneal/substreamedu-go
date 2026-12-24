import React, { useEffect, useState } from 'react';
import { UserDto } from '../../interfaces/response/UserDto';
import { userService } from '../../services/UserService';
import styles from './css/TelegramBotPage.module.css';
import { useIntl } from 'react-intl';
import { Send } from 'lucide-react';
import { Button, Input } from '../ui';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import '../../styles/pixzen.css';

const labels = {
    title: ['Study with Telegram', 'Учитесь в Telegram', 'Навчайтеся в Telegram'],
    intro: ['Connect the bot to review your cards. Daily reminders are optional.', 'Подключите бота для повторения карточек. Напоминания можно включить по желанию.', 'Підключіть бота для повторення карток. Нагадування можна ввімкнути за бажанням.'],
    connect: ['Connect to Telegram Bot', 'Подключить бота', 'Підключити бота'],
    schedule: ['Daily reminders', 'Ежедневные напоминания', 'Щоденні нагадування'],
    time: ['Time', 'Время', 'Час'],
    topic: ['Remind me about', 'О чём напоминать', 'Про що нагадувати'],
    all: ['Cards and homework', 'Карточки и домашка', 'Картки й домашні завдання'],
    cards: ['Cards only', 'Только карточки', 'Лише картки'],
    homework: ['Homework only', 'Только домашка', 'Лише домашні завдання'],
    activate: ['Send this command in your private chat with the bot to turn reminders on. You can snooze a reminder for an hour.', 'Чтобы включить напоминания, отправьте команду в личный чат с ботом. Напоминание можно отложить на час.', 'Щоб увімкнути нагадування, надішліть команду в особистий чат із ботом. Нагадування можна відкласти на годину.'],
    copy: ['Copy command', 'Скопировать команду', 'Скопіювати команду'],
    copied: ['Copied', 'Скопировано', 'Скопійовано'],
    manual: ['Select and copy the command manually.', 'Выделите и скопируйте команду вручную.', 'Виділіть і скопіюйте команду вручну.'],
    loadFailed: ['Unable to fetch user data. Please try again later.', 'Не удалось загрузить данные аккаунта. Попробуйте позже.', 'Не вдалося завантажити дані акаунта. Спробуйте пізніше.'],
    loading: ['Loading...', 'Загрузка…', 'Завантаження…'],
    noUser: ['User data not available.', 'Данные аккаунта недоступны.', 'Дані акаунта недоступні.'],
    stop: ['To stop, send', 'Для отключения отправьте', 'Щоб вимкнути, надішліть'],
};

const TelegramBotPage: React.FC = () => {
    usePixzenTheme();
    const lang = useIntl().locale.split('-')[0];
    const t = (key: keyof typeof labels) => labels[key][lang === 'uk' ? 2 : lang === 'ru' ? 1 : 0];
    const [clock, setClock] = useState('18:30');
    const [mode, setMode] = useState('all');
    const [copied, setCopied] = useState('');
    const [copying, setCopying] = useState(false);
    const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const zone = browserZone === 'Europe/Kiev' ? 'Europe/Kyiv' : browserZone;
    const command = clock ? `/reminders ${clock} ${zone} ${mode}` : '';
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

    const [user, setUser] = useState<UserDto | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        const fetchUserData = async () => {
            try {
                const response = await userService.getCabinetInfo();
                setUser(response.data);
            } catch (err) {
                console.error('Error fetching user data:', err);
                setError(true);
            } finally {
                setLoading(false);
            }
        };

        fetchUserData();
    }, []);

    if (loading) {
        return (
            <div className={styles.pageWrapper}>
                <div className="pixzenGrain" aria-hidden="true" />
                <div className={styles.loading}>{t('loading')}</div>
            </div>
        );
    }

    if (error) {
        return (
            <div className={styles.pageWrapper}>
                <div className="pixzenGrain" aria-hidden="true" />
                <div className={styles.error}>{t('loadFailed')}</div>
            </div>
        );
    }

    if (!user) {
        return (
            <div className={styles.pageWrapper}>
                <div className="pixzenGrain" aria-hidden="true" />
                <div className={styles.error}>{t('noUser')}</div>
            </div>
        );
    }

    return (
        <div className={styles.pageWrapper}>
            <div className="pixzenGrain" aria-hidden="true" />
            <div className={styles.content}>
                <div className={styles.container}>
                    <div className={styles.heroSection}>
                        <h1 className={styles.heroTitle}>{t('title')}</h1>
                        <p className={styles.heroSubtitle}>{t('intro')}</p>
                        <a href={`https://t.me/substreamedu_bot?start=${encodeURIComponent(user.telegramToken || '')}`}
                            target="_blank" rel="noopener noreferrer" className={styles.heroCta}>
                            <Send size={18} aria-hidden="true" /> {t('connect')}
                        </a>
                        <section className={styles.schedule}>
                            <h2>{t('schedule')}</h2>
                            <div className={styles.fields}>
                                <label>{t('time')}
                                    <Input type="time" value={clock} onChange={e=>{setClock(e.target.value); setCopied('');}}/>
                                </label>
                                <label>{t('topic')}
                                    <select value={mode} onChange={e=>{setMode(e.target.value); setCopied('');}}>
                                        {(['all','cards','homework'] as const).map(key=>
                                            <option key={key} value={key}>{t(key)}</option>)}
                                    </select>
                                </label>
                            </div>
                            <p>{t('activate')}</p>
                            <div className={styles.command}>
                                <code>{command}</code>
                                <Button variant="secondary" disabled={!clock || copying} onClick={copy}>
                                    {command && copied === command ? t('copied') : t('copy')}
                                </Button>
                            </div>
                            {copied === 'manual' && <p role="alert">{t('manual')}</p>}
                            <p>{t('stop')} <code>/reminders off</code></p>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TelegramBotPage;