import React, { Suspense, lazy, useContext } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AuthContext } from '../store/AuthContext';
import { urls } from '../constants/urls';
import ProtectedRoute from './ProtectedRoute';
import { UserRole } from '../constants/roles';
import HomePage from '../components/HomePage/HomePage';
import LoadingPage from '../components/LoadingPage/LoadingPage';
import { RouteSEO } from '../components/SEO/RouteSEO';

const SubtitleViewer = lazy(() => import('../components/SubtitleViewer/SubtitleViewer'));
const DictionaryPage = lazy(() => import('../components/DictionaryPage/DictionaryPage'));
const SubtitlesPage = lazy(() => import('../components/SubtitlesPage/SubtitlesPage'));
const LoginPage = lazy(() => import('../components/LoginPage/LoginPage'));
const DashboardPage = lazy(() => import('../components/DashboardPage/DashboardPage'));
const VideoPage = lazy(() => import('../components/VideoPage/VideoPage'));
const NotFoundPage = lazy(() => import('../components/NotFoundPage/NotFoundPage'));
const DictionaryItemsPage = lazy(() => import('../components/DictionaryItemsPage/DictionaryItemsPage'));
const SubscribePage = lazy(() => import('../components/Subscribe/SubscribePage'));
const TelegramBotPage = lazy(() => import('../components/TelegramBotPage/TelegramBotPage'));
const SongSearchPlayer = lazy(() => import('../components/SongsPage/SongSearchPlayer'));
const LearningPage = lazy(() => import('../components/LearningPage/LearningPage'));
const TextPasteHighlighter = lazy(() => import('../components/TextPasteHighlighter/TextPasteHighlighter'));
const TiktokPage = lazy(() => import('../components/TiktokPage/TiktokPage'));
const AdminDashboard = lazy(() => import('../components/AdminDashboard/AdminDashboard'));
const StudentLessonPage = lazy(() => import('../components/LessonPage/StudentLessonPage'));
const BooksCatalogPage = lazy(() => import('../components/BooksPage/BooksCatalogPage'));
const BookReaderPage = lazy(() => import('../components/BooksPage/BookReaderPage'));
const DesignSystemPage = lazy(() => import('../components/DesignSystemPage/DesignSystemPage'));
const ProfilePage = lazy(() => import('../components/ProfilePage/ProfilePage'));
const GroupsPage = lazy(() => import('../components/GroupsPage/GroupsPage'));
const GroupDetailPage = lazy(() => import('../components/GroupsPage/GroupDetailPage'));
const LessonLibraryPage = lazy(() => import('../components/LessonPage/LessonLibraryPage'));

const AppRoutes = () => {
    const { isLoggedIn } = useContext(AuthContext);
    const { pathname } = useLocation();
    // The route fallback and the dashboard share one animation timeline across the lazy import.
    const dashboardStart = React.useMemo(() => {
        if (pathname === '/dashboard' || pathname === '/dashboard/' || (pathname === '/' && isLoggedIn)) return performance.now();
    }, [isLoggedIn, pathname]);

    return (
        <>
            <RouteSEO />
            <Suspense fallback={<LoadingPage dashboardStart={dashboardStart} />}>
                <Routes>
                <Route path="/" element={isLoggedIn ? <DashboardPage startedAt={dashboardStart} /> : <HomePage />} />
                <Route path="/dashboard" element={<DashboardPage startedAt={dashboardStart} />} />
                <Route path="/telegramBot" element={<TelegramBotPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/groups" element={<GroupsPage />} />
                <Route path="/groups/:groupId" element={<GroupDetailPage />} />
                <Route path="/teacher" element={<LessonLibraryPage />} />
                <Route path="/lessons" element={<LessonLibraryPage />} />

                <Route path="/tt" element={<TiktokPage />} />
                <Route path="/dictionary" element={<DictionaryPage />} />
                <Route path="/subtitles" element={<SubtitlesPage />} />
                <Route path="/songs" element={<SongSearchPlayer />} />
                <Route path="/videos" element={<VideoPage />} />
                <Route path="/subscribe" element={<SubscribePage />} />
                <Route path="/learning" element={<LearningPage />} />
                <Route path={urls.login} element={<LoginPage />} />
                <Route path="/subtitles/:fileId" element={<SubtitleViewer />} />
                <Route path="/dictionary/resources/:resourceName" element={<DictionaryItemsPage />} />
                <Route path="/text-paste" element={<TextPasteHighlighter />} />
                <Route path="/books" element={<BooksCatalogPage />} />
                <Route path="/books/:bookId" element={<BookReaderPage />} />
                <Route path="/lesson/:shareToken" element={<StudentLessonPage />} />
                <Route path="/ui-kit" element={<DesignSystemPage />} />

                <Route element={<ProtectedRoute requiredRole={UserRole.SYSTEM_ADMIN} />}>
                    <Route path="/admin" element={<AdminDashboard />} />
                </Route>

                {/* Dedicated Interactive Demo Routes */}
                <Route path="/demo" element={<VideoPage hideGoogleDrive={true} />} />
                <Route path="/youtube-demo" element={<VideoPage hideGoogleDrive={true} />} />
                <Route path="/movies" element={<VideoPage hideGoogleDrive={true} />} />
                <Route path="/songs-demo" element={<SongSearchPlayer />} />
                <Route path="/texts-demo" element={<TextPasteHighlighter />} />
                <Route path="/subtitles-demo" element={<SubtitlesPage />} />
                <Route path="/dictionary-demo" element={<DictionaryPage />} />
                <Route path="/review-demo" element={<LearningPage />} />

                <Route path="*" element={<NotFoundPage />} />
            </Routes>
        </Suspense>
        </>
    );
};

export default AppRoutes;