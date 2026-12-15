import React, { useState, useContext } from 'react';
import Flashcards from './Flashcards';
import { ActivePractice } from './ActivePractice';
import { GuestMiniSession } from './components/GuestMiniSession';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { AuthContext } from '../../store/AuthContext';
import { AuthService } from '../../services/AuthService';

interface PracticeWord {
    word: string;
    translation?: string;
    definition?: string;
    context?: string;
}

const LearningPage: React.FC = () => {
    usePixzenTheme();
    const { isLoggedIn } = useContext(AuthContext);
    const isAuthenticated = isLoggedIn || Boolean(AuthService.getUserEmail());
    const [activeTab, setActiveTab] = useState<'flashcards' | 'active_practice'>('flashcards');
    const [practiceWords, setPracticeWords] = useState<PracticeWord[]>([]);

    const handleStartActivePractice = (words: PracticeWord[]) => {
        setPracticeWords(words);
        setActiveTab('active_practice');
    };

    return (
        <div className="w-full min-h-[calc(100dvh-56px)] bg-canvas text-ink pt-4 sm:pt-6 pb-8 sm:pb-16 relative">
            <div className="pixzenGrain" aria-hidden="true" />
            {!isAuthenticated ? (
                <GuestMiniSession />
            ) : activeTab === 'flashcards' ? (
                <Flashcards onStartActivePractice={handleStartActivePractice} />
            ) : (
                <ActivePractice
                    initialWords={practiceWords}
                    onBackToFlashcards={() => setActiveTab('flashcards')}
                />
            )}
        </div>
    );
};

export default LearningPage;
