import React, { useCallback, useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useIntl } from 'react-intl';
import {
    AlertCircle,
    ArrowUpRight,
    Camera,
    CheckCircle2,
    Globe,
    LogOut,
    MessageCircle,
    Pencil,
    Send,
    Lightbulb,
    Tag,
    Users,
    X,
} from 'lucide-react';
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
import { usePromo } from '../Subscribe/hooks/usePromo';
import LanguageSelector from '../LanguageSelector/LanguageSelector';
import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    EmptyState,
    Input,
    LoadingToSuccessButton,
    PageHeader,
    Row,
    RowList,
    Skeleton,
} from '../ui';
import type { LoadingButtonState } from '../ui/LoadingToSuccessButton';
import EditProfileModal from './EditProfileModal';
import { getProfileInitial } from './avatarUtils';
import styles from './ProfilePage.module.css';

const TELEGRAM_SUPPORT_URL = 'https://t.me/substreamEdu';

const getMeterToneClass = (count: number, limit: number): string => {
    if (count >= limit) return styles.meterDanger;
    if (count >= limit * 0.8) return styles.meterWarning;
    return styles.meterDefault;
};

const ProfilePage: React.FC = () => {
    usePixzenTheme();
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
    const [isEditProfileOpen, setIsEditProfileOpen] = useState<boolean>(false);
    const [avatarBroken, setAvatarBroken] = useState<boolean>(false);
    const isTeacherAnywhere = myGroups.some((g) => g.myRole === 'teacher');

    const { promoCode, setPromoCode, status: promoStatus, message: promoMessage, applyPromo, resetStatus } = usePromo();

    const loadProfile = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await userService.getCabinetInfo();
            const cabinetUser = response.data;
            setUser(cabinetUser);
            setAvatarBroken(false);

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

    const handlePromoSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        applyPromo();
    };

    const handleSaveProfile = useCallback(async (payload: UpdateProfileDto) => {
        const response = await userService.updateProfile(payload);
        setUser(response.data);
        setAvatarBroken(false);
    }, []);

    const handleQuickJoinGroup = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = groupJoinCode.trim();
        if (!trimmed) {
            setGroupJoinError('Enter a class invite code.');
            return;
        }
        setGroupJoinLoading(true);
        setGroupJoinError(null);
        try {
            const res = await GroupService.joinByCode(trimmed);
            setGroupJoinCode('');
            navigate(`/groups/${res.group.id}`);
        } catch (err: unknown) {
            const apiErr = err as { response?: { data?: { message?: string } } };
            setGroupJoinError(apiErr?.response?.data?.message || 'Invalid invite code.');
        } finally {
            setGroupJoinLoading(false);
        }
    };

    const isPremium = Boolean(user?.isPremium);
    // Open beta: nothing is capped, so quotas and the upgrade offer would mislead.
    const isUnlimited = isPremium || !isUsageLimitsEnabled();
    const translationCount = user?.translationCount ?? 0;
    const savedWordsCount = user?.savedWordsCount ?? 0;
    const displayedSavedWordsCount = isPremium && dictionaryWordsCount !== null ? dictionaryWordsCount : savedWordsCount;
    const telegramBotHref = user?.telegramToken
        ? `https://t.me/substreamedu_bot?start=${user.telegramToken}`
        : '/telegramBot';

    return (
        <div className={styles.page}>
            <div className={styles.container}>
                <PageHeader
                    title="Account"
                    subtitle={loading ? 'Loading account details...' : user?.email || 'Manage your plan, limits, and learning preferences.'}
                    actions={
                        <Button variant="secondary" onClick={handleLogout}>
                            <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                            Log out
                        </Button>
                    }
                />

                {loading ? (
                    <div className={styles.stack} aria-busy="true" aria-label="Loading profile">
                        <Skeleton variant="card" />
                        <Skeleton variant="card" />
                        <Skeleton variant="card" />
                    </div>
                ) : error || !user ? (
                    <Card>
                        <CardContent className={styles.emptyCardContent}>
                            <EmptyState
                                icon={<AlertCircle size={20} strokeWidth={1.75} />}
                                title="Could not load account"
                                description={error || 'Account data is currently unavailable.'}
                                action={
                                    <Button variant="primary" onClick={loadProfile}>
                                        Try again
                                    </Button>
                                }
                            />
                        </CardContent>
                    </Card>
                ) : (
                    <div className={styles.stack}>
                        {/* 1. Account & Plan */}
                        <Card>
                            <CardContent className={styles.accountCardContent}>
                                <div className={styles.accountIdentity}>
                                    <button
                                        type="button"
                                        className={styles.avatarButton}
                                        onClick={() => setIsEditProfileOpen(true)}
                                        aria-label="Edit profile photo and name"
                                    >
                                        {user.avatarUrl && !avatarBroken ? (
                                            <img
                                                src={user.avatarUrl}
                                                alt=""
                                                className={styles.avatarImage}
                                                onError={() => setAvatarBroken(true)}
                                            />
                                        ) : (
                                            <span aria-hidden="true">
                                                {getProfileInitial(user.displayName, user.email)}
                                            </span>
                                        )}
                                        <span className={styles.avatarEditBadge} aria-hidden="true">
                                            <Camera size={11} strokeWidth={2} />
                                        </span>
                                    </button>
                                    <div className={styles.accountMeta}>
                                        <div className={styles.emailRow}>
                                            <span className={styles.emailText}>
                                                {user.displayName || user.email}
                                            </span>
                                            <Badge variant={isPremium ? 'accent' : 'default'}>
                                                {isPremium ? 'Premium' : isUnlimited ? 'Open beta' : 'Free plan'}
                                            </Badge>
                                        </div>
                                        <p className={styles.planCaption}>
                                            {isPremium
                                                ? 'Unlimited translations, saved words, and contextual AI.'
                                                : isUnlimited ? 'Everything is free during the open beta.' : `Includes ${FREE_TRANSLATION_LIMIT} translations and ${FREE_SAVED_WORDS_LIMIT} saved words.`}
                                        </p>
                                    </div>
                                </div>

                                <div className={styles.accountActions}>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={() => setIsEditProfileOpen(true)}
                                    >
                                        <Pencil size={15} strokeWidth={1.75} aria-hidden="true" />
                                        Edit profile
                                    </Button>
                                    {isPremium ? (
                                        <Button variant="secondary" asChild>
                                            <Link to="/subscribe">View plans</Link>
                                        </Button>
                                    ) : !isUnlimited && (
                                        <Button variant="accent" asChild>
                                            <Link to="/subscribe">
                                                <Lightbulb size={16} strokeWidth={1.75} aria-hidden="true" />
                                                Upgrade to Premium
                                            </Link>
                                        </Button>
                                    )}
                                </div>
                            </CardContent>
                        </Card>

                        {/* 2. Usage & Limits */}
                        <Card>
                            <CardHeader>
                                <CardTitle>{isUnlimited && !isPremium ? 'Usage' : 'Usage and limits'}</CardTitle>
                                <CardDescription>
                                    {isPremium
                                        ? 'Your account has unlimited quota on all learning tools.'
                                        : isUnlimited ? 'There are no limits during the open beta.'
                                        : 'Track your current free-tier usage across subtitles, books, and songs.'}
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className={styles.limitsGrid}>
                                    <div className={styles.limitItem}>
                                        <div className={styles.limitHeader}>
                                            <span className={styles.limitLabel}>Translations</span>
                                            <span className={styles.limitValue}>
                                                {isUnlimited
                                                    ? `${translationCount.toLocaleString()} · Unlimited`
                                                    : `${translationCount.toLocaleString()} / ${FREE_TRANSLATION_LIMIT}`}
                                            </span>
                                        </div>
                                        {!isUnlimited && (
                                            <progress
                                                className={`${styles.meter} ${getMeterToneClass(translationCount, FREE_TRANSLATION_LIMIT)}`}
                                                value={Math.min(translationCount, FREE_TRANSLATION_LIMIT)}
                                                max={FREE_TRANSLATION_LIMIT}
                                                aria-label="Translations usage"
                                            />
                                        )}
                                    </div>

                                    <div className={styles.limitItem}>
                                        <div className={styles.limitHeader}>
                                            <span className={styles.limitLabel}>Saved words</span>
                                            <span className={styles.limitValue}>
                                                {isUnlimited
                                                    ? `${displayedSavedWordsCount.toLocaleString()} · Unlimited`
                                                    : `${savedWordsCount.toLocaleString()} / ${FREE_SAVED_WORDS_LIMIT}`}
                                            </span>
                                        </div>
                                        {!isUnlimited && (
                                            <progress
                                                className={`${styles.meter} ${getMeterToneClass(savedWordsCount, FREE_SAVED_WORDS_LIMIT)}`}
                                                value={Math.min(savedWordsCount, FREE_SAVED_WORDS_LIMIT)}
                                                max={FREE_SAVED_WORDS_LIMIT}
                                                aria-label="Saved words usage"
                                            />
                                        )}
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* 3. Promo Code */}
                        <Card>
                            <CardHeader>
                                <CardTitle className={styles.titleWithIcon}>
                                    <Tag size={16} strokeWidth={1.75} aria-hidden="true" />
                                    Promo code
                                </CardTitle>
                                <CardDescription>
                                    {isPremium
                                        ? 'Premium is already active on your account.'
                                        : 'Have an invite or promo code? Activate Premium access immediately.'}
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                {isPremium ? (
                                    <div className={styles.premiumActiveNote}>
                                        <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
                                        <span>All Premium features are unlocked.</span>
                                    </div>
                                ) : (
                                    <form className={styles.promoForm} onSubmit={handlePromoSubmit} noValidate>
                                        <div className={styles.promoInputGroup}>
                                            <div className={styles.promoInputWrap}>
                                                <Input
                                                    value={promoCode}
                                                    onChange={(e) => {
                                                        setPromoCode(e.target.value);
                                                        resetStatus();
                                                    }}
                                                    placeholder={intl.formatMessage({
                                                        id: 'paymentPage.promo.placeholder',
                                                        defaultMessage: 'Enter promo code',
                                                    })}
                                                    aria-label="Promo code"
                                                    invalid={promoStatus === 'error'}
                                                    disabled={promoStatus === 'loading'}
                                                />
                                                {promoCode && (
                                                    <button
                                                        type="button"
                                                        className={styles.promoClear}
                                                        onClick={() => {
                                                            setPromoCode('');
                                                            resetStatus();
                                                        }}
                                                        aria-label="Clear promo code"
                                                    >
                                                        <X size={16} strokeWidth={1.75} aria-hidden="true" />
                                                    </button>
                                                )}
                                            </div>
                                            <LoadingToSuccessButton
                                                state={
                                                    (promoStatus === 'loading'
                                                        ? 'loading'
                                                        : promoStatus === 'success'
                                                            ? 'success'
                                                            : 'idle') as LoadingButtonState
                                                }
                                                className={styles.promoSubmit}
                                                onClick={applyPromo}
                                                idleLabel={intl.formatMessage({
                                                    id: 'paymentPage.promo.apply',
                                                    defaultMessage: 'Apply',
                                                })}
                                                loadingLabel="..."
                                                successLabel={intl.formatMessage({
                                                    id: 'paymentPage.promo.applied',
                                                    defaultMessage: 'Applied',
                                                })}
                                            />
                                        </div>
                                        {promoMessage && (
                                            <p
                                                role="status"
                                                aria-live="polite"
                                                className={
                                                    promoStatus === 'success'
                                                        ? styles.feedbackSuccess
                                                        : styles.feedbackError
                                                }
                                            >
                                                {promoMessage}
                                            </p>
                                        )}
                                    </form>
                                )}
                            </CardContent>
                        </Card>

                        {/* 4. Groups & Classes */}
                        <Card>
                            <CardHeader>
                                <CardTitle className={styles.titleWithIcon}>
                                    <Users size={16} strokeWidth={1.75} aria-hidden="true" />
                                    Groups and classes
                                </CardTitle>
                                <CardDescription>
                                    Join a teacher’s group with a class code or manage your own classes.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <form className={styles.promoForm} onSubmit={handleQuickJoinGroup} noValidate>
                                    <div className={styles.promoInputGroup}>
                                        <div className={styles.promoInputWrap}>
                                            <Input
                                                value={groupJoinCode}
                                                onChange={(e) => {
                                                    setGroupJoinCode(e.target.value);
                                                    if (groupJoinError) setGroupJoinError(null);
                                                }}
                                                placeholder="Enter class code (e.g. AB23-CD45)"
                                                aria-label="Class invite code"
                                                invalid={Boolean(groupJoinError)}
                                                disabled={groupJoinLoading}
                                            />
                                        </div>
                                        <Button type="submit" variant="primary" disabled={groupJoinLoading}>
                                            {groupJoinLoading ? 'Joining...' : 'Join'}
                                        </Button>
                                    </div>
                                    {groupJoinError && (
                                        <p role="alert" className={styles.feedbackError}>
                                            {groupJoinError}
                                        </p>
                                    )}
                                    {!isTeacherAnywhere && (
                                        <p className={styles.planCaption}>
                                            By joining a group, your teacher will see your vocabulary count and review activity.
                                        </p>
                                    )}
                                </form>

                                {myGroups.length > 0 && (
                                    <div className={styles.profileGroupsList}>
                                        <RowList>
                                            {myGroups.map((grp) => (
                                                <Row
                                                    key={grp.id}
                                                    leading={<Badge variant="cefr">{grp.targetLevel || 'B1'}</Badge>}
                                                    title={
                                                        <span className={styles.emailRow}>
                                                            <span>{grp.name}</span>
                                                            <Badge variant={grp.myRole === 'teacher' ? 'accent' : 'default'}>
                                                                {grp.myRole === 'teacher' ? 'Teacher' : 'Student'}
                                                            </Badge>
                                                        </span>
                                                    }
                                                    subtitle={`${grp.memberCount} ${grp.memberCount === 1 ? 'member' : 'members'}`}
                                                    trailing={
                                                        <Button variant="ghost" size="sm" asChild>
                                                            <Link to={`/groups/${grp.id}`}>
                                                                Open
                                                                <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
                                                            </Link>
                                                        </Button>
                                                    }
                                                />
                                            ))}
                                        </RowList>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* 5. Settings & Integrations */}
                        <Card>
                            <CardHeader>
                                <CardTitle>Preferences and integrations</CardTitle>
                                <CardDescription>
                                    Configure your translation language and connected tools.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <RowList>
                                    <Row
                                        leading={<Globe size={16} strokeWidth={1.75} aria-hidden="true" />}
                                        title="Translation language"
                                        subtitle="Target language for word and subtitle translations"
                                        trailing={
                                            <LanguageSelector
                                                currentLanguage={fluentLanguage}
                                                onLanguageSelect={handleFluentLangSelect}
                                                detectedRegion={detectedRegion}
                                                placement="top"
                                            />
                                        }
                                    />
                                    <Row
                                        leading={<Send size={16} strokeWidth={1.75} aria-hidden="true" />}
                                        title="Telegram Bot"
                                        subtitle="Daily FSRS spaced-repetition lessons in Telegram"
                                        trailing={
                                            user.telegramToken ? (
                                                <Button variant="secondary" size="sm" asChild>
                                                    <a
                                                        href={telegramBotHref}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                    >
                                                        Connect bot
                                                        <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
                                                    </a>
                                                </Button>
                                            ) : (
                                                <Button variant="secondary" size="sm" asChild>
                                                    <Link to="/telegramBot">Open setup</Link>
                                                </Button>
                                            )
                                        }
                                    />
                                    <Row
                                        leading={<MessageCircle size={16} strokeWidth={1.75} aria-hidden="true" />}
                                        title="Telegram support"
                                        subtitle="Questions, bug reports, or free teacher access"
                                        trailing={
                                            <Button variant="ghost" size="sm" asChild>
                                                <a
                                                    href={TELEGRAM_SUPPORT_URL}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    Open chat
                                                    <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
                                                </a>
                                            </Button>
                                        }
                                    />
                                </RowList>
                            </CardContent>
                        </Card>
                    </div>
                )}
            </div>
            {user && (
                <EditProfileModal
                    isOpen={isEditProfileOpen}
                    user={user}
                    onClose={() => setIsEditProfileOpen(false)}
                    onSave={handleSaveProfile}
                />
            )}
        </div>
    );
};

export default ProfilePage;
