import React from 'react';
import { Link } from 'react-router-dom';
import { FormattedMessage } from 'react-intl';
import { motion } from 'framer-motion';
import {
    ArrowRight,
    Play,
    Music,
    FileText,
    BookOpen,
    Send,
    Film,
    Layers,
    Users,
} from 'lucide-react';
import { RecentVideo } from '../../../hooks/useRecentVideos';
import { dashboardItemVariants } from '../dashboardUtils';
import styles from '../css/DashboardPage.module.css';

const MotionLink = typeof motion.create === 'function' ? motion.create(Link) : motion(Link);

interface DashboardFormatCardsProps {
    latestRecentVideo: RecentVideo | null;
    heroVideoTargetUrl: string;
}

export const DashboardFormatCards: React.FC<DashboardFormatCardsProps> = ({
    latestRecentVideo,
    heroVideoTargetUrl,
}) => {
    return (
        <>
            <h2 className={styles.sectionHeading}><FormattedMessage id="dashboard.learnFromContent" defaultMessage="Learn from content" /></h2>

            {/* FEATURED MEDIA ACTION: RESUME OR EXPLORE VIDEO */}
            <MotionLink
                to={heroVideoTargetUrl}
                className={`${styles.bentoCard} ${styles.cardHeroVideo}`}
                variants={dashboardItemVariants}
            >
                <div className={styles.heroCardBody}>
                    <div className={styles.formatHeaderLeft}>
                        <Film size={20} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                        <div className={styles.heroTextGroup}>
                            <h3 className={styles.heroTitle}>
                                {latestRecentVideo ? (
                                    <FormattedMessage id="dashboard.bento.resume" defaultMessage="Resume Watching" />
                                ) : (
                                    <FormattedMessage id="dashboard.uploadMovie" defaultMessage="Video-based learning" />
                                )}
                            </h3>
                            <p className={styles.heroDescription}>
                                {latestRecentVideo ? (
                                    latestRecentVideo.name
                                ) : (
                                    <FormattedMessage
                                        id="dashboard.uploadMovieDesc"
                                        defaultMessage="Open a YouTube video from the link or a movie / TV series from your computer. Watch, read the subtitles, and save new words and phrases to your dictionary."
                                    />
                                )}
                            </p>
                        </div>
                    </div>
                </div>

                <div className={styles.heroFooter}>
                    <span className={styles.primaryActionBtn}>
                        <Play size={14} fill="currentColor" strokeWidth={0} aria-hidden="true" />
                        {latestRecentVideo ? (
                            <FormattedMessage id="dashboard.bento.continue" defaultMessage="Continue" />
                        ) : (
                            <FormattedMessage id="dashboard.bento.browseCatalog" defaultMessage="Explore Catalog" />
                        )}
                    </span>
                </div>
            </MotionLink>

            {/* HAIRLINE LIST OF CONTENT FORMATS (DESIGN.md §4.3: Lists before cards) */}
            <div className={styles.formatList}>
                <Link to="/songs" className={styles.formatRow}>
                    <div className={styles.formatRowMain}>
                        <Music size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                        <div className={styles.formatCopy}>
                            <h3 className={styles.cardTitle}>
                                <FormattedMessage id="dashboard.learnWithSongs" defaultMessage="Learning with songs" />
                            </h3>
                            <p className={styles.cardDescription}>
                                <FormattedMessage
                                    id="dashboard.learnWithSongs.desc"
                                    defaultMessage="Listen to your favorite music, read the lyrics, and highlight words and phrases to save."
                                />
                            </p>
                        </div>
                    </div>
                    <ArrowRight size={16} strokeWidth={1.75} className={styles.quietChevron} aria-hidden="true" />
                </Link>

                <Link to="/books" className={styles.formatRow}>
                    <div className={styles.formatRowMain}>
                        <BookOpen size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                        <div className={styles.formatCopy}>
                            <h3 className={styles.cardTitle}>
                                <FormattedMessage id="dashboard.learnWithBooks" defaultMessage="Learning with books" />
                            </h3>
                            <p className={styles.cardDescription}>
                                <FormattedMessage
                                    id="dashboard.learnWithBooks.desc"
                                    defaultMessage="Read graded books by CEFR levels or upload EPUB/TXT files, highlight words, and save them to your deck."
                                />
                            </p>
                        </div>
                    </div>
                    <ArrowRight size={16} strokeWidth={1.75} className={styles.quietChevron} aria-hidden="true" />
                </Link>

                <Link to="/text-paste" className={styles.formatRow}>
                    <div className={styles.formatRowMain}>
                        <FileText size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                        <div className={styles.formatCopy}>
                            <h3 className={styles.cardTitle}>
                                <FormattedMessage id="dashboard.learnWithText" defaultMessage="Learning with texts" />
                            </h3>
                            <p className={styles.cardDescription}>
                                <FormattedMessage
                                    id="dashboard.learnWithText.desc"
                                    defaultMessage="Write or paste any text, highlight individual words or entire phrases, and add them to your dictionary."
                                />
                            </p>
                        </div>
                    </div>
                    <ArrowRight size={16} strokeWidth={1.75} className={styles.quietChevron} aria-hidden="true" />
                </Link>

                <Link to="/subtitles" className={styles.formatRow}>
                    <div className={styles.formatRowMain}>
                        <Layers size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                        <div className={styles.formatCopy}>
                            <h3 className={styles.cardTitle}>
                                <FormattedMessage id="dashboard.uploadSubtitles" defaultMessage="Learning with subtitles" />
                            </h3>
                            <p className={styles.cardDescription}>
                                <FormattedMessage
                                    id="dashboard.uploadSubtitles.desc"
                                    defaultMessage="Upload a subtitle file and save any words or phrases to learn."
                                />
                            </p>
                        </div>
                    </div>
                    <ArrowRight size={16} strokeWidth={1.75} className={styles.quietChevron} aria-hidden="true" />
                </Link>
            </div>

            <h2 className={styles.sectionHeading}><FormattedMessage id="dashboard.classes" defaultMessage="Classes and practice" /></h2>

            <div className={styles.formatList}>
                <Link to="/groups" className={styles.formatRow}>
                    <div className={styles.formatRowMain}>
                        <Users size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                        <div className={styles.formatCopy}>
                            <h3 className={styles.cardTitle}>
                                <FormattedMessage id="dashboard.groups" defaultMessage="Groups and classes" />
                            </h3>
                            <p className={styles.cardDescription}>
                                <FormattedMessage
                                    id="dashboard.groups.desc"
                                    defaultMessage="Join a class with an invite code, open assigned lessons, or manage your students."
                                />
                            </p>
                        </div>
                    </div>
                    <ArrowRight size={16} strokeWidth={1.75} className={styles.quietChevron} aria-hidden="true" />
                </Link>

                <Link to="/telegramBot" className={styles.formatRow}>
                    <div className={styles.formatRowMain}>
                        <Send size={18} strokeWidth={1.75} className={styles.rowIcon} aria-hidden="true" />
                        <div className={styles.formatCopy}>
                            <h3 className={styles.cardTitle}>
                                <FormattedMessage id="dashboard.telegramBot" defaultMessage="Telegram bot practice" />
                            </h3>
                            <p className={styles.cardDescription}>
                                <FormattedMessage
                                    id="dashboard.telegramBot.desc"
                                    defaultMessage="Review saved words and phrases daily in a convenient format right in Telegram."
                                />
                            </p>
                        </div>
                    </div>
                    <ArrowRight size={16} strokeWidth={1.75} className={styles.quietChevron} aria-hidden="true" />
                </Link>
            </div>
        </>
    );
};
