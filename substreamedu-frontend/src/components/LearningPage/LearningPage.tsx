import React, { useState, useContext } from 'react';
import Flashcards from './Flashcards';
import { ActivePractice } from './ActivePractice';
import { GuestMiniSession } from './components/GuestMiniSession';
import type { PracticeWord } from './utils/practiceExercises';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';
import { AuthContext } from '../../store/AuthContext';
import { AuthService } from '../../services/AuthService';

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
        <>
            {!isAuthenticated ? (
                <GuestMiniSession />
            ) : activeTab === 'flashcards' ? (
                <Flashcards onStartActivePractice={handleStartActivePractice} />
            ) : (
                <ActivePractice words={practiceWords} onBackToFlashcards={() => setActiveTab('flashcards')} />
            )}
        </>
    );
};

export default LearningPage;
