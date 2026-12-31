import React, { FormEvent, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useIntl } from 'react-intl';
import { ArrowRight, ArrowUpRight, Pencil, X } from 'lucide-react';
import { AuthContext } from '../../store/AuthContext';
import { LanguageContext } from '../LanguageContext';
import { AuthService } from '../../services/AuthService';
import { DictionaryService } from '../../services/DictionaryService';
import { GroupService, LearningGroup } from '../../services/GroupService';
import { userService } from '../../services/UserService';
import { RegionService } from '../../services/RegionService';
import { UserDto } from '../../interfaces/response/UserDto';
import { UpdateProfileDto } from '../../interfaces/request/UpdateUserDto';
import { FREE_SAVED_WORDS_LIMIT, FREE_TRANSLATION_LIMIT } from '../../constants/limits';
import { isUsageLimitsEnabled } from '../../constants/featureFlags';
import { SUPPORTED_LANGUAGES } from '../../constants/languageConfig';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { useRoomHeader } from '../LearningPage/room/useRoomHeader';
import { usePromo } from '../Subscribe/hooks/usePromo';
import LanguageSelector from '../LanguageSelector/LanguageSelector';
import { JoinField } from '../GroupsPage/JoinField';
import base from '../GroupsPage/GroupsPage.module.css';
import { translateKnown } from '../../locales/knownMessages';
import { AccountScene } from './AccountScene';
import { draftOf, EditProfile, ProfileDraft } from './EditProfile';
import styles from './ProfilePage.module.css';

const TELEGRAM_SUPPORT_URL = 'https://t.me/substreamEdu';

/** The account as a scene: the visitor stands on their own bench (Spec 208, DESIGN.md §12). */
const ProfilePage: React.FC = () => {
    usePixzenTheme();
    useRoomHeader('me');
    const intl = useIntl();
    const navigate = useNavigate();
    const { setIsLoggedIn } = useContext(AuthContext);
    const { fluentLanguage, setFluentLanguage } = useContext(LanguageContext);

    const [user, setUser] = useState<UserDto | null>(null);
    const [dictionaryWordsCount, setDictionaryWordsCount] = useState<number | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [detectedRegion, setDetectedRegion] = useState<string>('US');
    const [groupJoinCode, setGroupJoinCode] = useState<string>('');
    const [groupJoinLoading, setGroupJoinLoading] = useState<boolean>(false);
    const [groupJoinError, setGroupJoinError] = useState<string | null>(null);
    const [myGroups, setMyGroups] = useState<LearningGroup[]>([]);
    /** Not null while the profile is being edited. */
    const [draft, setDraft] = useState<ProfileDraft | null>(null);
    const [brokenPhoto, setBrokenPhoto] = useState<string>('');
    const isTeacherAnywhere = myGroups.some((g) => g.myRole === 'teacher');

    const { promoCode, setPromoCode, status: promoStatus, message: promoMessage, applyPromo, resetStatus } = usePromo();

    const loadProfile = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await userService.getCabinetInfo();
            const cabinetUser = response.data;
            setUser(cabinetUser);

            if (cabinetUser?.isPremium) {
                try {
                    const stats = await DictionaryService.fetchDashboardStats();
                    if (typeof stats?.totalWords === 'number') {
                        setDictionaryWordsCount(stats.totalWords);
                    }
                } catch {
                    setDictionaryWordsCount(null);
                }
            } else {
                setDictionaryWordsCount(null);
            }
        } catch {
            setError('Unable to load your account details. Please try again.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadProfile();
        RegionService.getRegion().then(setDetectedRegion).catch(() => {});
        GroupService.listGroups()
            .then((list) => setMyGroups(list))
            .catch(() => {});
    }, [loadProfile]);

    const handleLogout = () => {
        AuthService.logout();
        setIsLoggedIn(false);
        navigate('/login');
    };

    const handleFluentLangSelect = (code: string) => {
        if (!code || code === 'en' || !SUPPORTED_LANGUAGES.some((l) => l.code === code)) {
            setFluentLanguage('');
            try {
                localStorage.removeItem('fluentLanguage');
            } catch {
                // Ignore storage access errors in restricted browsers.
            }
            return;
        }
        setFluentLanguage(code);
        try {
            localStorage.setItem('fluentLanguage', code);
        } catch {
            // Ignore storage access errors in restricted browsers.
        }
    };

    const promoBusy = promoStatus === 'loading' || promoStatus === 'success';
    const handlePromoSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (!promoBusy) applyPromo();
    };

    const handleSaveProfile = useCallback(async (payload: UpdateProfileDto) => {
        const response = await userService.updateProfile(payload);
        setUser(response.data);
    }, []);

    const handleQuickJoinGroup = async () => {
        const code = groupJoinCode.trim();
        if (!code) {
            setGroupJoinError('Enter a class invite code.');
            return;
        }
        setGroupJoinLoading(true);
        setGroupJoinError(null);
        try {
            const { group } = await GroupService.joinByCode(code);
            navigate(`/groups/${group.id}`);
        } catch (err: unknown) {
            const apiErr = err as { response?: { data?: { message?: string } } };
            setGroupJoinError(apiErr?.response?.data?.message || 'Invalid invite code.');
            setGroupJoinLoading(false);
        }
    };

    const startEditing = () => {
        if (!user) return;
        setDraft(draftOf(user));
        window.scrollTo(0, 0);
    };
    // The form gives the focus back to the button that opened it, before anything is painted without a focus.
    const editButton = useRef<HTMLButtonElement>(null);
    const wasEditing = useRef(false);
    useLayoutEffect(() => {
        if (wasEditing.current && !draft) editButton.current?.focus();
        wasEditing.current = Boolean(draft);
    }, [draft]);

    const isPremium = Boolean(user?.isPremium);
    // Open beta: nothing is capped, so quotas and the upgrade offer would mislead.
    const isUnlimited = isPremium || !isUsageLimitsEnabled();
    const translationCount = user?.translationCount ?? 0;
    const savedWordsCount = user?.savedWordsCount ?? 0;
    const displayedSavedWordsCount = isPremium && dictionaryWordsCount !== null ? dictionaryWordsCount : savedWordsCount;
    const shown = user && (draft ?? draftOf(user));
    const photo = shown && shown.photo !== brokenPhoto ? shown.photo : '';

    return (
        <div className={`${base.page} ${styles.page}`}>
            <div className={styles.first}>
                <div className={base.panel}>
                    <h1 id="account-title">{draft
                        ? intl.formatMessage({ id: 'profile.edit', defaultMessage: 'Edit profile' })
                        : intl.formatMessage({ id: 'profile.title', defaultMessage: 'Account' })}</h1>
                    {loading ? (
                        <p role="status" className={base.wait}>{intl.formatMessage({ id: 'profile.loading', defaultMessage: 'Loading account details...' })}</p>
                    ) : error || !user ? (
                        <div className={base.message} role="alert">
                            <p className={styles.strong}>{intl.formatMessage({ id: 'profile.loadFailedTitle', defaultMessage: 'Could not load account' })}</p>
                            <p>{error ? translateKnown(intl, error) : intl.formatMessage({ id: 'profile.unavailable', defaultMessage: 'Account data is currently unavailable.' })}</p>
                            <button type="button" className={base.boxButton} onClick={loadProfile}>
                                {intl.formatMessage({ id: 'profile.tryAgain', defaultMessage: 'Try again' })}
                            </button>
                        </div>
                    ) : draft ? (
                        <EditProfile user={user} draft={draft} onChange={setDraft} onSave={handleSaveProfile} onClose={() => setDraft(null)} />
                    ) : <>
                        {user.displayName && <p className={styles.email} data-private>{user.email}</p>}
                        <p className={styles.strong}>
                            {isPremium
                                ? intl.formatMessage({ id: 'profile.planPremium', defaultMessage: 'Premium' })
                                : isUnlimited
                                    ? intl.formatMessage({ id: 'profile.planBeta', defaultMessage: 'Open beta' })
                                    : intl.formatMessage({ id: 'profile.planFree', defaultMessage: 'Free plan' })}
                        </p>
                        <p className={base.legend}>
                            {isPremium
                                ? intl.formatMessage({ id: 'profile.planPremiumHint', defaultMessage: 'Unlimited translations, saved words, and contextual AI.' })
                                : isUnlimited
                                    ? intl.formatMessage({ id: 'profile.planBetaHint', defaultMessage: 'Everything is free during the open beta.' })
                                    : intl.formatMessage({ id: 'profile.planFreeHint', defaultMessage: 'Includes {translations} translations and {words} saved words.' }, {
                                        translations: FREE_TRANSLATION_LIMIT,
                                        words: FREE_SAVED_WORDS_LIMIT,
                                    })}
                        </p>
                        {!isUnlimited && (
                            <div className={base.actions}>
                                <Link to="/subscribe" className={base.boxButton}>
                                    {intl.formatMessage({ id: 'profile.upgrade', defaultMessage: 'Upgrade to Premium' })}
                                    <ArrowRight size={24} aria-hidden="true" />
                                </Link>
                            </div>
                        )}
                        <div className={base.actions}>
                            <button ref={editButton} type="button" className={isUnlimited ? base.boxButton : base.textButton} onClick={startEditing}>
                                <Pencil size={isUnlimited ? 22 : 18} aria-hidden="true" />
                                {intl.formatMessage({ id: 'profile.edit', defaultMessage: 'Edit profile' })}
                            </button>
                            {isPremium && (
                                <Link to="/subscribe" className={base.textButton}>{intl.formatMessage({ id: 'profile.viewPlans', defaultMessage: 'View plans' })}</Link>
                            )}
                            <button type="button" className={base.textButton} onClick={handleLogout}>
                                {intl.formatMessage({ id: 'profile.logOut', defaultMessage: 'Log out' })}
                            </button>
                        </div>
                    </>}
                </div>
                {(loading || user) && (
                    <div className={`${base.view} ${styles.view}`}>
                        <AccountScene
                            name={shown ? shown.name.trim() || user!.email : ''}
                            photo={photo}
                            onPhotoError={() => setBrokenPhoto(photo)}
                            counts={user && !loading ? {
                                words: isUnlimited ? { value: displayedSavedWordsCount } : { value: savedWordsCount, limit: FREE_SAVED_WORDS_LIMIT },
                                translations: isUnlimited ? { value: translationCount } : { value: translationCount, limit: FREE_TRANSLATION_LIMIT },
                            } : undefined}
                            onEdit={user && !loading && !draft ? startEditing : undefined}
                        />
                    </div>
                )}
            </div>

            {user && !loading && <>
                <section className={styles.section} aria-labelledby="account-classes">
                    <div className={styles.aside}>
                        <h2 id="account-classes">{intl.formatMessage({ id: 'profile.classes', defaultMessage: 'Groups and classes' })}</h2>
                        <p>{intl.formatMessage({ id: 'profile.classesHint', defaultMessage: 'Join a teacher’s group with a class code or manage your own classes.' })}</p>
                    </div>
                    <div className={styles.things}>
                        {myGroups.length > 0 && (
                            <ul className={styles.lines}>
                                {myGroups.map(group => (
                                    <li key={group.id}>
                                        <Link to={`/groups/${group.id}`} className={styles.line}>
                                            <span className={styles.lineText}>
                                                <strong>{group.name}</strong>
                                                <span>{[
                                                    group.targetLevel || 'B1',
                                                    group.myRole === 'teacher'
                                                        ? intl.formatMessage({ id: 'groups.roleTeacher', defaultMessage: 'Teacher' })
                                                        : intl.formatMessage({ id: 'groups.roleStudent', defaultMessage: 'Student' }),
                                                    intl.formatMessage({ id: 'groups.members', defaultMessage: '{count, plural, one {# member} other {# members}}' }, { count: group.memberCount }),
                                                ].join(' · ')}</span>
                                            </span>
                                            <ArrowRight size={26} aria-hidden="true" />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <div className={styles.narrow}>
                            <JoinField
                                value={groupJoinCode}
                                onChange={value => { setGroupJoinCode(value); setGroupJoinError(null); }}
                                onSubmit={handleQuickJoinGroup}
                                joining={groupJoinLoading}
                                error={groupJoinError && translateKnown(intl, groupJoinError)}
                                privacy={!isTeacherAnywhere}
                            />
                        </div>
                    </div>
                </section>

                <section className={styles.section} aria-labelledby="account-settings">
                    <div className={styles.aside}>
                        <h2 id="account-settings">{intl.formatMessage({ id: 'profile.preferences', defaultMessage: 'Preferences and integrations' })}</h2>
                    </div>
                    <ul className={styles.lines}>
                        <li className={styles.line}>
                            <span className={styles.lineText}>
                                <strong>{intl.formatMessage({ id: 'profile.language', defaultMessage: 'Translation language' })}</strong>
                                <span>{intl.formatMessage({ id: 'profile.languageHint', defaultMessage: 'Target language for word and subtitle translations' })}</span>
                            </span>
                            <LanguageSelector currentLanguage={fluentLanguage} onLanguageSelect={handleFluentLangSelect} detectedRegion={detectedRegion} />
                        </li>
                        <li className={styles.line}>
                            <span className={styles.lineText}>
                                <strong>{intl.formatMessage({ id: 'profile.telegramBot', defaultMessage: 'Telegram Bot' })}</strong>
                                <span>{intl.formatMessage({ id: 'profile.telegramBotHint', defaultMessage: 'Daily FSRS spaced-repetition lessons in Telegram' })}</span>
                            </span>
                            <span className={styles.lineLinks}>
                                {user.telegramToken && (
                                    <a href={`https://t.me/substreamedu_bot?start=${encodeURIComponent(user.telegramToken)}`} target="_blank" rel="noopener noreferrer" className={base.textButton}>
                                        {intl.formatMessage({ id: 'profile.connectBot', defaultMessage: 'Connect bot' })}
                                        <ArrowUpRight size={18} aria-hidden="true" />
                                    </a>
                                )}
                                <Link to="/telegramBot" className={base.textButton}>{intl.formatMessage({ id: 'profile.openSetup', defaultMessage: 'Open setup' })}</Link>
                            </span>
                        </li>
                        <li className={styles.line}>
                            <span className={styles.lineText}>
                                <strong>{intl.formatMessage({ id: 'profile.support', defaultMessage: 'Telegram support' })}</strong>
                                <span>{intl.formatMessage({ id: 'profile.supportHint', defaultMessage: 'Questions, bug reports, or free teacher access' })}</span>
                            </span>
                            <a href={TELEGRAM_SUPPORT_URL} target="_blank" rel="noopener noreferrer" className={base.textButton}>
                                {intl.formatMessage({ id: 'profile.openChat', defaultMessage: 'Open chat' })}
                                <ArrowUpRight size={18} aria-hidden="true" />
                            </a>
                        </li>
                    </ul>
                </section>

                <section className={styles.section} aria-labelledby="account-promo">
                    <div className={styles.aside}>
                        <h2 id="account-promo">{intl.formatMessage({ id: 'profile.promo', defaultMessage: 'Promo code' })}</h2>
                        <p>{isPremium
                            ? intl.formatMessage({ id: 'profile.promoUnlocked', defaultMessage: 'All Premium features are unlocked.' })
                            : intl.formatMessage({ id: 'profile.promoHint', defaultMessage: 'Have an invite or promo code? Activate Premium access immediately.' })}</p>
                    </div>
                    {!isPremium && (
                        <form className={styles.narrow} onSubmit={handlePromoSubmit} noValidate>
                            <div className={base.field} data-invalid={promoStatus === 'error'}>
                                <input type="text" value={promoCode} autoComplete="off" spellCheck="false" readOnly={promoBusy}
                                    onChange={event => { setPromoCode(event.target.value); resetStatus(); }}
                                    placeholder={intl.formatMessage({ id: 'paymentPage.promo.placeholder', defaultMessage: 'Enter promo code' })}
                                    aria-label={intl.formatMessage({ id: 'profile.promo', defaultMessage: 'Promo code' })}
                                    aria-invalid={promoStatus === 'error'} aria-describedby={promoMessage ? 'promo-message' : undefined} />
                                {promoCode && !promoBusy && (
                                    <button type="button" className={styles.clear} onClick={() => { setPromoCode(''); resetStatus(); }}
                                        aria-label={intl.formatMessage({ id: 'profile.promoClear', defaultMessage: 'Clear promo code' })}>
                                        <X size={22} aria-hidden="true" />
                                    </button>
                                )}
                                <button type="submit" className={`${base.submit} ${styles.apply}`} disabled={promoBusy} aria-busy={promoStatus === 'loading'}>
                                    {promoStatus === 'success'
                                        ? intl.formatMessage({ id: 'paymentPage.promo.applied', defaultMessage: 'Applied' })
                                        : intl.formatMessage({ id: 'paymentPage.promo.apply', defaultMessage: 'Apply' })}
                                </button>
                            </div>
                            {promoMessage && <p id="promo-message" role="status" className={base.alert}>{promoMessage}</p>}
                        </form>
                    )}
                </section>
            </>}
        </div>
    );
};

export default ProfilePage;
