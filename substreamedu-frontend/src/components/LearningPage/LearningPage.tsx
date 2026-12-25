import React, { useState, useContext } from 'react';
import Flashcards from './Flashcards';
import { ActivePractice } from './ActivePractice';
import { GuestMiniSession } from './components/GuestMiniSession';
import { PlainRoom } from './room/PlainRoom';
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
        <>
            {!isAuthenticated ? (
                <GuestMiniSession />
            ) : activeTab === 'flashcards' ? (
                <Flashcards onStartActivePractice={handleStartActivePractice} />
            ) : (
                <PlainRoom>
                    <ActivePractice
                        initialWords={practiceWords}
                        onBackToFlashcards={() => setActiveTab('flashcards')}
                    />
                </PlainRoom>
            )}
        </>
    );
};

export default LearningPage;
